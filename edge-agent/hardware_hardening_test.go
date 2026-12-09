package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

type hardeningMockFS struct {
	exists map[string]bool
	files  map[string][]byte
	bins   map[string]bool
}

func (m hardeningMockFS) Exists(path string) bool { return m.exists[path] }
func (m hardeningMockFS) ReadFile(path string) ([]byte, error) {
	if d, ok := m.files[path]; ok {
		return d, nil
	}
	return nil, os.ErrNotExist
}
func (m hardeningMockFS) LookPath(bin string) bool { return m.bins[bin] }

func TestHailoProbeCrossArchDoesNotGetClobbered(t *testing.T) {
	fs := hardeningMockFS{
		exists: map[string]bool{
			"/dev/hailo0":       true,
			"/dev/dri/renderD128": true,
		},
		files: map[string][]byte{
			"/proc/device-tree/model": []byte("Industrial IPC x86_64"),
			"/proc/cpuinfo":           []byte("flags : avx2"),
		},
		bins: map[string]bool{"hailortcli": true},
	}
	p := ProbeHardware(fs)
	if p.PreferredFormat != "hef" {
		t.Fatalf("expected preferred_format=hef for Hailo-8 PCIe card, got %s", p.PreferredFormat)
	}
	foundHailo := false
	for _, a := range p.Accelerators {
		if a == "hailo8" {
			foundHailo = true
		}
	}
	if !foundHailo {
		t.Fatalf("expected hailo8 in accelerators, got %v", p.Accelerators)
	}
}

func TestMissingThermalSensorReportsNegativeOne(t *testing.T) {
	tmp := t.TempDir()
	_ = os.WriteFile(filepath.Join(tmp, "meminfo"), []byte("MemTotal: 4096000 kB\nMemAvailable: 2048000 kB\n"), 0o644)
	cfg := CgroupConfig{
		ProcPath:         tmp,
		ThermalGlob:      filepath.Join(tmp, "thermal_zone*", "temp"),
		MemoryMaxMB:      2048,
		MemoryDegradePct: 80,
		MemoryHighPct:    90,
	}
	snap := SampleHardwareHealth(cfg)
	if snap.TempPeakC != -1.0 {
		t.Fatalf("expected missing thermal sensor to report -1.0C, got %.2f", snap.TempPeakC)
	}
}

func TestScanBootStateAndLoraBackupRollback(t *testing.T) {
	tmp := t.TempDir()
	sm, err := NewSlotManager(tmp)
	if err != nil {
		t.Fatal(err)
	}
	baseBytes := []byte("GGUF_BASE_MODEL_BYTES")
	if _, err := sm.StageAndActivate(ArtifactManifest{
		ModelName: "qwen-ops",
		Tag:       "v1.0",
		Format:    "gguf",
		Variant:   "jetson_orin",
	}, baseBytes, ""); err != nil {
		t.Fatal(err)
	}

	if _, err := sm.StageLoraAdapter(ArtifactManifest{ModelName: "qwen-ops", Tag: "lora-v1"}, []byte("LORA_GOOD_V1"), ""); err != nil {
		t.Fatal(err)
	}
	loraPath, err := sm.StageLoraAdapter(ArtifactManifest{ModelName: "qwen-ops", Tag: "lora-v2-bad"}, []byte("LORA_BAD_V2"), "")
	if err != nil {
		t.Fatal(err)
	}

	// Simulate reboot: reload cleanly via NewSlotManager + ScanBootState
	sm2, err := NewSlotManager(tmp)
	if err != nil {
		t.Fatal(err)
	}
	booted := sm2.ScanBootState()
	if len(booted) != 1 || booted[0].ActiveLoraTag != "lora-v2-bad" {
		t.Fatalf("expected boot scan to restore lora-v2-bad, got %+v", booted)
	}

	fromTag, toTag, _, err := sm2.Rollback("qwen-ops")
	if err != nil {
		t.Fatal(err)
	}
	if fromTag != "lora-v2-bad" || toTag != "lora-v1" {
		t.Fatalf("expected LoRA rollback lora-v2-bad -> lora-v1, got %s -> %s", fromTag, toTag)
	}
	restored, err := os.ReadFile(loraPath)
	if err != nil || string(restored) != "LORA_GOOD_V1" {
		t.Fatalf("expected restored LoRA bytes LORA_GOOD_V1, got %q (%v)", string(restored), err)
	}
}

func TestRollbackUpdatesActiveTagQuarantineAndSampleB64(t *testing.T) {
	tmp := t.TempDir()
	st, err := OpenStore(tmp)
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	sm, err := NewSlotManager(tmp)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := sm.StageAndActivate(ArtifactManifest{ModelName: "pcb", Tag: "v1.0", Variant: "all"}, []byte("V1_GOOD"), ""); err != nil {
		t.Fatal(err)
	}
	if _, err := sm.StageAndActivate(ArtifactManifest{ModelName: "pcb", Tag: "v2.0", Variant: "all"}, []byte("V2_BAD"), ""); err != nil {
		t.Fatal(err)
	}
	wd := NewDriftWatchdog(DefaultDriftConfig(), BaselineDistribution())
	rm := NewRuntimeManager("edge-01", DefaultCgroupConfig(), sm, wd, st)
	rm.activeModel = "pcb"
	rm.activeTag = "v2.0"

	body, _ := json.Marshal(TelemetryInput{
		FeatureBucket: 10,
		Confidence:    0.15,
		LatencyMs:     12.0,
		PHash:         "deadbeef1234",
		SampleB64:     "AQID",
	})
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/infer", bytes.NewReader(body))
	rm.Handler().ServeHTTP(rec, req)
	if rec.Code != 200 {
		t.Fatalf("expected 200 on /infer, got %d", rec.Code)
	}
	samples, err := st.PendingHardExamples(5)
	if err != nil || len(samples) == 0 || samples[0].SampleB64 != "AQID" {
		t.Fatalf("expected captured SampleB64=AQID, got %+v (%v)", samples, err)
	}

	rm.TriggerDeterministicRollback("pcb", "kl_spike", 0.91)
	if rm.activeTag != "v1.0" || rm.quarantinedTag != "v2.0" {
		t.Fatalf("expected activeTag=v1.0 quarantinedTag=v2.0, got %s / %s", rm.activeTag, rm.quarantinedTag)
	}
}
