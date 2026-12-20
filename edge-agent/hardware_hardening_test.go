package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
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

func TestWarmupCheckFailurePreservesActiveSlotAndPercentiles(t *testing.T) {
	tmp := t.TempDir()
	sm, err := NewSlotManager(tmp)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := sm.StageAndActivate(ArtifactManifest{ModelName: "vision", Tag: "v1.0", Variant: "all"}, []byte("V1"), ""); err != nil {
		t.Fatal(err)
	}
	sm.WarmupCheck = func(modelName, tag, binPath string) error {
		return errors.New("synthetic warmup fail")
	}
	if _, err := sm.StageAndActivate(ArtifactManifest{ModelName: "vision", Tag: "v2.0", Variant: "all"}, []byte("V2"), ""); err == nil {
		t.Fatal("expected StageAndActivate to abort when WarmupCheck returns error")
	}
	m := sm.LoadManifest("vision")
	if m.ActiveTag != "v1.0" {
		t.Fatalf("expected active slot preserved on v1.0, got %s", m.ActiveTag)
	}

	wd := NewDriftWatchdog(DefaultDriftConfig(), BaselineDistribution())
	for i := 0; i < 10; i++ {
		wd.Observe(128, 0.95, float64(5+i))
	}
	dec := wd.Evaluate(SampleHardwareHealth(DefaultCgroupConfig()))
	if dec.P50LatencyMs <= 0 || dec.P95LatencyMs < dec.P50LatencyMs || dec.P99LatencyMs < dec.P95LatencyMs || dec.FPS <= 0 {
		t.Fatalf("invalid latency percentiles or FPS: %+v", dec)
	}
	// Verify +/-18% jitter on normal 30s polling interval (prevents thundering-herd spikes on fleet reboot)
	seen := map[time.Duration]bool{}
	for i := 0; i < 40; i++ {
		d0 := nextSyncBackoff(30*time.Second, 0)
		if d0 < 24*time.Second || d0 > 36*time.Second {
			t.Fatalf("normal poll jitter out of bounds [24s,36s]: d0=%v", d0)
		}
		seen[d0] = true
	}
	if len(seen) < 5 {
		t.Fatalf("expected randomized jitter across normal 30s polling intervals, got only %d distinct values", len(seen))
	}
	d2 := nextSyncBackoff(30*time.Second, 2)
	if d2 < 80*time.Second {
		t.Fatalf("unexpected backoff duration d2=%v", d2)
	}
}

func TestAutoCalibratingWatchdogLocalAuthAndPersistentQuarantine(t *testing.T) {
	wd := NewAutoCalibratingWatchdog(DefaultDriftConfig(), 10)
	hw := SampleHardwareHealth(DefaultCgroupConfig())
	for i := 0; i < 10; i++ {
		wd.Observe(42, 0.96, 8.0)
	}
	dec := wd.Evaluate(hw)
	if dec.ShouldRollback || dec.KLScore != 0.0 {
		t.Fatalf("expected clean calibrated baseline without false rollback, got %+v", dec)
	}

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
	os.Setenv("MLOPS_LOCAL_TOKEN", "local-secret")
	defer os.Unsetenv("MLOPS_LOCAL_TOKEN")
	rm := NewRuntimeManager("edge-02", DefaultCgroupConfig(), sm, wd, st)
	rm.SetActive("vision", "v1.0", "A", "")
	rm.SetQuarantine("vision", "v2.0")

	if qm, _ := st.GetState("quarantined_model"); qm != "vision" {
		t.Fatalf("expected persisted quarantine model vision, got %q", qm)
	}
	if !rm.IsQuarantined("vision", "v2.0") {
		t.Fatal("expected IsQuarantined(vision, v2.0) == true")
	}

	recUnauth := httptest.NewRecorder()
	reqUnauth := httptest.NewRequest(http.MethodPost, "/infer", bytes.NewReader([]byte(`{"feature_bucket":42,"confidence":0.95,"latency_ms":5}`)))
	rm.Handler().ServeHTTP(recUnauth, reqUnauth)
	if recUnauth.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when MLOPS_LOCAL_TOKEN omitted, got %d", recUnauth.Code)
	}

	recAuth := httptest.NewRecorder()
	reqAuth := httptest.NewRequest(http.MethodPost, "/infer", bytes.NewReader([]byte(`{"feature_bucket":42,"confidence":0.95,"latency_ms":5}`)))
	reqAuth.Header.Set("X-MLOps-Local-Token", "local-secret")
	rm.Handler().ServeHTTP(recAuth, reqAuth)
	if recAuth.Code != http.StatusOK {
		t.Fatalf("expected 200 with valid X-MLOps-Local-Token, got %d", recAuth.Code)
	}
}

func TestNativeOSTelemetryReportsHostMemoryOnDesktopAndNonLinux(t *testing.T) {
	totalMB, usedMB, cpuPct, _ := sampleOSTelemetry()
	// On Windows/macOS runners, sampleOSTelemetry returns positive real host RAM (> 0 MB).
	// On Linux CI runners, SampleHardwareHealth reads /proc/meminfo directly.
	cfg := DefaultCgroupConfig()
	snap := SampleHardwareHealth(cfg)
	if snap.MemTotalMB <= 0 {
		t.Fatalf("expected positive MemTotalMB on host OS, got %d (sampleOSTelemetry=%v/%v cpu=%.2f)", snap.MemTotalMB, totalMB, usedMB, cpuPct)
	}
	if snap.CPUUsedPct < 0 || snap.CPUUsedPct > 100 {
		t.Fatalf("expected CPUUsedPct in [0,100], got %.2f", snap.CPUUsedPct)
	}
}

func TestStorePersistsOfflineEd25519PubKey(t *testing.T) {
	tmp := t.TempDir()
	st, err := OpenStore(tmp)
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	if err := st.SetState("ed25519_pubkey", "TEST_PUBKEY_B64"); err != nil {
		t.Fatal(err)
	}
	got, err := st.GetState("ed25519_pubkey")
	if got != "TEST_PUBKEY_B64" || err != nil {
		t.Fatalf("expected persisted ed25519_pubkey TEST_PUBKEY_B64, got %q (%v)", got, err)
	}
}

func TestRemediateHardwarePressureClampsAndAutoRollbacks(t *testing.T) {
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
	if _, err := sm.StageAndActivate(ArtifactManifest{ModelName: "vision", Tag: "v1.0", Variant: "all"}, []byte("V1_SAFE"), ""); err != nil {
		t.Fatal(err)
	}
	if _, err := sm.StageAndActivate(ArtifactManifest{ModelName: "vision", Tag: "v2.0-heavy", Variant: "all"}, []byte("V2_HEAVY"), ""); err != nil {
		t.Fatal(err)
	}
	wd := NewDriftWatchdog(DefaultDriftConfig(), BaselineDistribution())
	rm := NewRuntimeManager("edge-remediate", DefaultCgroupConfig(), sm, wd, st)
	rm.SetActive("vision", "v2.0-heavy", "B", "")

	hwHot := HardwareHealthSnapshot{
		MemTotalMB:       4096,
		MemUsedMB:        3850,
		MemUsedPct:       94.0,
		TempPeakC:        87.5,
		ThermalCritical:  true,
		OOMRisk:          true,
		DegradeBatchSize: true,
		Reason:           "thermal_critical 87.5C >= 85.0C",
	}
	rm.RemediateHardwarePressure(hwHot)
	if !rm.IsRemediated() || rm.activeTag != "v2.0-heavy" {
		t.Fatalf("expected remediated=true after 1st pressure tick without premature rollback, got %v / %s", rm.IsRemediated(), rm.activeTag)
	}
	rm.RemediateHardwarePressure(hwHot)
	if rm.activeTag != "v1.0" || rm.quarantinedTag != "v2.0-heavy" {
		t.Fatalf("expected sustained critical pressure rollback to v1.0 & quarantine v2.0-heavy, got active=%s quarantined=%s", rm.activeTag, rm.quarantinedTag)
	}
}

func TestExtendedMultiSiliconProbesAndDoctor(t *testing.T) {
	cuda := ProbeHardware(hardeningMockFS{
		exists: map[string]bool{"/dev/nvidia0": true},
		bins:   map[string]bool{"nvidia-smi": true, "trtexec": true},
	})
	if cuda.HWClass != "cuda_gpu" {
		t.Fatalf("expected cuda_gpu for workstation NVIDIA GPU, got %s", cuda.HWClass)
	}

	intelNPU := ProbeHardware(hardeningMockFS{
		exists: map[string]bool{"/dev/accel/accel0": true},
	})
	if intelNPU.PreferredFormat != "openvino" {
		t.Fatalf("expected openvino for Intel NPU, got %s", intelNPU.PreferredFormat)
	}

	amd := ProbeHardware(hardeningMockFS{
		exists: map[string]bool{"/dev/kfd": true},
	})
	if amd.HWClass != "amd_rocm" {
		t.Fatalf("expected amd_rocm for /dev/kfd, got %s", amd.HWClass)
	}

	qnn := ProbeHardware(hardeningMockFS{
		exists: map[string]bool{"/dev/adsprpc-smd": true},
	})
	if qnn.HWClass != "qualcomm_qnn" {
		t.Fatalf("expected qualcomm_qnn for /dev/adsprpc-smd, got %s", qnn.HWClass)
	}

	for _, ext := range []string{"model.rknn", "model.xml", "model.mlmodelc"} {
		bin, args := discoverAutoRunner(ext)
		if bin == "" && len(args) == 0 {
			t.Logf("python unavailable in subshell for %s (acceptable in bare containers)", ext)
		}
	}

	tmp := t.TempDir()
	modelsDir := filepath.Join(tmp, "models")
	_ = os.MkdirAll(modelsDir, 0o755)
	_ = os.WriteFile(filepath.Join(modelsDir, "stale.patched.tmp"), []byte("tmp"), 0o644)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(200)
	}))
	defer srv.Close()
	diag := RunHardwareDoctor(AgentConfig{APIURL: srv.URL + "/v1", StateDir: tmp, APIKey: "mlops_live_test"}, cuda)
	if diag["cleaned_tmp_files"] != 1 || diag["api_reachable"] != true {
		t.Fatalf("unexpected RunHardwareDoctor output: %+v", diag)
	}
}

func TestLoadAgentEnvFileAndDeviceName(t *testing.T) {
	tmp := t.TempDir()
	envPath := filepath.Join(tmp, "agent.env")
	_ = os.WriteFile(envPath, []byte("# comment\nMLOPS_API_KEY=mlops_live_env_test\nMLOPS_DEVICE_NAME=\"factory-jetson-09\"\n"), 0o600)
	t.Setenv("MLOPS_AGENT_ENV", envPath)
	prevKey, hadKey := os.LookupEnv("MLOPS_API_KEY")
	prevName, hadName := os.LookupEnv("MLOPS_DEVICE_NAME")
	_ = os.Unsetenv("MLOPS_API_KEY")
	_ = os.Unsetenv("MLOPS_DEVICE_NAME")
	defer func() {
		if hadKey {
			_ = os.Setenv("MLOPS_API_KEY", prevKey)
		} else {
			_ = os.Unsetenv("MLOPS_API_KEY")
		}
		if hadName {
			_ = os.Setenv("MLOPS_DEVICE_NAME", prevName)
		} else {
			_ = os.Unsetenv("MLOPS_DEVICE_NAME")
		}
	}()

	cfg := loadConfig()
	if cfg.APIKey != "mlops_live_env_test" || cfg.DeviceName != "factory-jetson-09" {
		t.Fatalf("expected env file credentials and name, got key=%q name=%q", cfg.APIKey, cfg.DeviceName)
	}
	if !cfg.AutoRunner {
		t.Fatal("expected AutoRunner to default true when MLOPS_ENABLE_AUTO_RUNNER is unset")
	}
}

func TestTypedSlotAliasAndAutoRunnerDiscovery(t *testing.T) {
	tmp := t.TempDir()
	sm, err := NewSlotManager(tmp)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := sm.StageAndActivate(ArtifactManifest{
		ModelName: "detector",
		Tag:       "v1.0",
		Format:    "onnx",
		Variant:   "all",
	}, []byte("ONNX_BYTES_V1"), ""); err != nil {
		t.Fatal(err)
	}
	rtPath := sm.ActiveRuntimePath("detector")
	if !strings.HasSuffix(rtPath, ".onnx") {
		t.Fatalf("expected typed .onnx ActiveRuntimePath, got %s", rtPath)
	}
	binPath := sm.ActiveBinaryPath("detector")
	if !strings.HasSuffix(binPath, "model.bin") {
		t.Fatalf("expected ActiveBinaryPath to remain model.bin, got %s", binPath)
	}

	// Switching format cleans previous typed alias and exposes the new extension cleanly.
	if _, err := sm.StageAndActivate(ArtifactManifest{
		ModelName: "detector",
		Tag:       "v2.0",
		Format:    "tflite",
		Variant:   "all",
	}, []byte("TFLITE_BYTES_V2"), ""); err != nil {
		t.Fatal(err)
	}
	rtPath2 := sm.ActiveRuntimePath("detector")
	if !strings.HasSuffix(rtPath2, ".tflite") {
		t.Fatalf("expected typed .tflite ActiveRuntimePath after update, got %s", rtPath2)
	}

	// Format hint works even on model.bin paths and passes --port when requested.
	bin, args := discoverAutoRunnerForFormat(filepath.Join(tmp, "model.bin"), "onnx", 9110)
	if bin != "" {
		joined := strings.Join(args, " ")
		if !strings.Contains(joined, "mlops_dev.runtime_runner") || !strings.Contains(joined, "--format onnx") || !strings.Contains(joined, "--port 9110") {
			t.Fatalf("unexpected auto-runner args: %v", args)
		}
	}

	t.Setenv("MLOPS_ENABLE_AUTO_RUNNER", "0")
	if loadConfig().AutoRunner {
		t.Fatal("expected MLOPS_ENABLE_AUTO_RUNNER=0 to disable auto-runner")
	}
}
