package main

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// mockFS implements FSReader to test multi-silicon probe paths deterministically.
type mockFS struct {
	files map[string]string
	bins  map[string]bool
}

func (m mockFS) Exists(path string) bool {
	_, ok := m.files[path]
	return ok
}

func (m mockFS) ReadFile(path string) ([]byte, error) {
	if v, ok := m.files[path]; ok {
		return []byte(v), nil
	}
	return nil, os.ErrNotExist
}

func (m mockFS) LookPath(bin string) bool {
	return m.bins[bin]
}

// TestBSDiff4RealVector verifies exact bit-for-bit reconstruction using a real
// BSDIFF40 patch emitted by sdk/server/ota_crypto.py generate_bsdiff4_patch().
func TestBSDiff4RealVector(t *testing.T) {
	oldData := append([]byte("MODEL_V1_WEIGHTS_"), bytes.Repeat([]byte{0x01, 0x02, 0x03, 0x04}, 50)...)
	oldData = append(oldData, []byte("_END_V1")...)

	expectedNew := append([]byte("MODEL_V2_WEIGHTS_"), bytes.Repeat([]byte{0x01, 0x02, 0x99, 0x04}, 50)...)
	expectedNew = append(expectedNew, []byte("_EXTRA_LORA_TAIL_V2")...)

	patchB64 := "QlNESUZGNDA9AAAAAAAAACcAAAAAAAAA7AAAAAAAAABCWmg5MUFZJlNZOQ5IrQABwWAAeIkACCAAUIYEBSppHqOEt7hLfYXdzZUr4lgliS4zJL8XckU4UJA5DkitQlpoOTFBWSZTWfH02d4AAABAEEAAAQAgACEAgoMXckU4UJDx9NneQlpoOTFBWSZTWUAXGzkAAAEeIAABEAAgJJRAgCAgADEA000EAB6hUbqXhddAYgp4u5IpwoSCALjZyA=="
	patchBytes, err := base64.StdEncoding.DecodeString(patchB64)
	if err != nil {
		t.Fatalf("decode vector: %v", err)
	}
	reconstructed, err := ApplyBSDiff4Patch(oldData, patchBytes)
	if err != nil {
		t.Fatalf("ApplyBSDiff4Patch failed: %v", err)
	}
	if !bytes.Equal(reconstructed, expectedNew) {
		t.Fatalf("bsdiff4 reconstruction mismatch: got %d bytes, want %d bytes", len(reconstructed), len(expectedNew))
	}
}

func TestEd25519VerificationAndTamperRejection(t *testing.T) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("keygen: %v", err)
	}
	pubB64 := base64.StdEncoding.EncodeToString(pub)

	payload := []byte("MOCK_TENSORRT_ENGINE_BINARY_PAYLOAD_V2")
	sum := sha256.Sum256(payload)
	shaHex := hex.EncodeToString(sum[:])

	msg := CanonicalArtifactMessage("defect-detector", "v2.0", "jetson_orin", shaHex, int64(len(payload)))
	sig := ed25519.Sign(priv, msg)
	sigB64 := base64.StdEncoding.EncodeToString(sig)

	manifest := ArtifactManifest{
		ModelName: "defect-detector",
		Tag:       "v2.0",
		Variant:   "jetson_orin",
		Format:    "tensorrt",
		SHA256:    shaHex,
		SizeBytes: int64(len(payload)),
		Signature: sigB64,
	}

	// 1. Valid signed artifact passes.
	if err := VerifyArtifactSignature(payload, manifest, pubB64); err != nil {
		t.Fatalf("expected valid Ed25519 signature to pass, got: %v", err)
	}

	// 2. Single-bit payload tamper rejected by SHA-256 + signature gate.
	tampered := append([]byte{}, payload...)
	tampered[0] ^= 0xff
	if err := VerifyArtifactSignature(tampered, manifest, pubB64); err == nil {
		t.Fatal("expected tampered payload to fail verification")
	}

	// 3. Tampered manifest SHA without re-signing rejected by Ed25519.
	tamperedSum := sha256.Sum256(tampered)
	manifest2 := manifest
	manifest2.SHA256 = hex.EncodeToString(tamperedSum[:])
	if err := VerifyArtifactSignature(tampered, manifest2, pubB64); err == nil {
		t.Fatal("expected spoofed sha256 without valid Ed25519 signature to fail")
	}

	// 4. Unsigned artifact rejected.
	manifestUnsigned := manifest
	manifestUnsigned.Signature = ""
	if err := VerifyArtifactSignature(payload, manifestUnsigned, pubB64); err == nil {
		t.Fatal("expected unsigned artifact to be rejected")
	}
}

func TestAtomicABSlotsAndSub300msRollback(t *testing.T) {
	tmp := t.TempDir()
	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	pubB64 := base64.StdEncoding.EncodeToString(pub)

	signArtifact := func(tag string, data []byte) ArtifactManifest {
		s := sha256.Sum256(data)
		h := hex.EncodeToString(s[:])
		msg := CanonicalArtifactMessage("defect-detector", tag, "all", h, int64(len(data)))
		sig := ed25519.Sign(priv, msg)
		return ArtifactManifest{
			ModelName: "defect-detector",
			Tag:       tag,
			Variant:   "all",
			Format:    "onnx",
			SHA256:    h,
			SizeBytes: int64(len(data)),
			Signature: base64.StdEncoding.EncodeToString(sig),
		}
	}

	sm, err := NewSlotManager(tmp)
	if err != nil {
		t.Fatalf("NewSlotManager: %v", err)
	}

	v1 := []byte("ONNX_BASELINE_V1")
	m1, err := sm.StageAndActivate(signArtifact("v1.0", v1), v1, pubB64)
	if err != nil {
		t.Fatalf("stage v1.0 failed: %v", err)
	}
	if m1.ActiveSlot != "A" || m1.LastGoodSlot != "A" || m1.PendingVerify {
		t.Fatalf("unexpected initial slot state: %+v", m1)
	}

	// Stage v2.0 into Slot B (Slot A stays intact on disk).
	v2 := []byte("ONNX_CANDIDATE_V2")
	m2, err := sm.StageAndActivate(signArtifact("v2.0", v2), v2, pubB64)
	if err != nil {
		t.Fatalf("stage v2.0 failed: %v", err)
	}
	if m2.ActiveSlot != "B" || m2.LastGoodSlot != "A" || !m2.PendingVerify {
		t.Fatalf("expected Slot B active & pending verification with Slot A preserved: %+v", m2)
	}

	// Roll back deterministically to Slot A in <300ms.
	fromTag, toTag, elapsed, err := sm.Rollback("defect-detector")
	if err != nil {
		t.Fatalf("rollback failed: %v", err)
	}
	if fromTag != "v2.0" || toTag != "v1.0" {
		t.Fatalf("unexpected rollback tags: %s -> %s", fromTag, toTag)
	}
	if elapsed >= 300*time.Millisecond {
		t.Fatalf("rollback exceeded 300ms budget: %v", elapsed)
	}
	activeBytes, err := os.ReadFile(sm.SlotBinaryPath("defect-detector", sm.LoadManifest("defect-detector").ActiveSlot))
	if err != nil || !bytes.Equal(activeBytes, v1) {
		t.Fatalf("active slot binary after rollback mismatch: %v", err)
	}

	// Stage v2.1 and promote to LastGood after 3 consecutive healthy watchdog ticks.
	v21 := []byte("ONNX_HEALTHY_V2_1")
	_, err = sm.StageAndActivate(signArtifact("v2.1", v21), v21, pubB64)
	if err != nil {
		t.Fatalf("stage v2.1 failed: %v", err)
	}
	for i := 0; i < 2; i++ {
		if promoted := sm.MarkHealthy("defect-detector"); promoted {
			t.Fatalf("promoted too early on health pass %d", i+1)
		}
	}
	if promoted := sm.MarkHealthy("defect-detector"); !promoted {
		t.Fatal("expected promotion to LastGood on 3rd healthy watchdog check")
	}
	if mf := sm.LoadManifest("defect-detector"); mf.LastGoodTag != "v2.1" || mf.PendingVerify {
		t.Fatalf("expected v2.1 promoted to LastGood: %+v", mf)
	}
}

func TestLoRAHotSwapPreservesBaseModel(t *testing.T) {
	tmp := t.TempDir()
	sm, _ := NewSlotManager(tmp)

	base := []byte("GGUF_QWEN2_5_3B_Q4_BASE_WEIGHTS")
	sumBase := sha256.Sum256(base)
	_, err := sm.StageAndActivate(ArtifactManifest{
		ModelName: "ops-slm-qwen",
		Tag:       "v1.0-base",
		Format:    "gguf",
		SHA256:    hex.EncodeToString(sumBase[:]),
		SizeBytes: int64(len(base)),
	}, base, "")
	if err != nil {
		t.Fatalf("base stage: %v", err)
	}

	lora := []byte("LORA_ADAPTER_DELTA_FACTORY_LINE_4")
	sumLora := sha256.Sum256(lora)
	loraPath, err := sm.StageLoraAdapter(ArtifactManifest{
		ModelName: "ops-slm-qwen",
		Tag:       "lora-shift-b",
		Format:    "lora",
		SHA256:    hex.EncodeToString(sumLora[:]),
		SizeBytes: int64(len(lora)),
	}, lora, "")
	if err != nil {
		t.Fatalf("StageLoraAdapter: %v", err)
	}
	if got, _ := os.ReadFile(loraPath); !bytes.Equal(got, lora) {
		t.Fatal("LoRA file contents mismatch")
	}
	// Ensure base GGUF weights remained untouched in Slot A.
	if baseAfter, _ := os.ReadFile(sm.SlotBinaryPath("ops-slm-qwen", "A")); !bytes.Equal(baseAfter, base) {
		t.Fatal("base GGUF weights should not be overwritten during LoRA swap")
	}
}

func TestSQLiteWALAndBoundedRingBuffer(t *testing.T) {
	tmp := t.TempDir()
	st, err := OpenStore(tmp)
	if err != nil {
		t.Fatalf("OpenStore: %v", err)
	}
	defer st.Close()

	mode, err := st.JournalMode()
	if err != nil || !strings.EqualFold(mode, "wal") {
		t.Fatalf("expected sqlite WAL journal_mode, got %q err=%v", mode, err)
	}

	// Enforce ring buffer eviction cap.
	st.maxEvents = 5
	for i := 0; i < 12; i++ {
		if err := st.QueueEvent("heartbeat", map[string]int{"seq": i}); err != nil {
			t.Fatalf("QueueEvent %d: %v", i, err)
		}
	}
	cnt, err := st.CountEvents()
	if err != nil || cnt != 5 {
		t.Fatalf("expected ring buffer capped at 5 rows, got %d (err=%v)", cnt, err)
	}

	// Hard-example deduplication via unique perceptual hash.
	_ = st.QueueHardExample(HardExampleRecord{
		DeviceID: "jetson-01", ModelName: "defect-detector", ModelTag: "v2.0",
		PHash: "f0a1b2c3d4e5f607", KLScore: 0.82, Confidence: 0.31,
	})
	_ = st.QueueHardExample(HardExampleRecord{
		DeviceID: "jetson-01", ModelName: "defect-detector", ModelTag: "v2.0",
		PHash: "f0a1b2c3d4e5f607", KLScore: 0.82, Confidence: 0.31,
	})
	samples, _ := st.PendingHardExamples(10)
	if len(samples) != 1 {
		t.Fatalf("expected perceptual hash dedup to yield 1 row, got %d", len(samples))
	}

	// Record incident for post-mortem generation.
	_ = st.RecordIncident(IncidentRecord{
		DeviceID: "jetson-01", ModelName: "defect-detector", FromTag: "v2.0", ToTag: "v1.0",
		TriggerReason: "kl_divergence_breach", RollbackMs: 4.2, KLScore: 0.82, TempPeakC: 72.5, MemUsedPct: 68.0,
	})
	incs, _ := st.PendingIncidents()
	if len(incs) != 1 || incs[0].TriggerReason != "kl_divergence_breach" {
		t.Fatalf("unexpected incidents: %+v", incs)
	}

	// Enforce byte-cap ring buffer eviction (mirrors 500 MB default cap) & unmetered Wi-Fi upload gating.
	st.maxHardExampleBytes = 120
	for i := 0; i < 4; i++ {
		_ = st.QueueHardExample(HardExampleRecord{
			DeviceID: "jetson-01", ModelName: "defect-detector", ModelTag: "v2.0",
			PHash: fmt.Sprintf("bytecap-%02d", i), SampleB64: strings.Repeat("A", 50),
		})
	}
	if totalBytes, _ := st.HardExamplesTotalBytes(); totalBytes > 120 {
		t.Fatalf("expected hard-example byte cap <=120, got %d", totalBytes)
	}

	netDir := t.TempDir()
	_ = os.MkdirAll(filepath.Join(netDir, "wwan0"), 0o755)
	_ = os.WriteFile(filepath.Join(netDir, "wwan0", "operstate"), []byte("up\n"), 0o644)
	if IsUnmeteredNetwork(netDir) {
		t.Fatal("expected cellular-only wwan0 link to defer heavy hard-example uploads")
	}
	_ = os.MkdirAll(filepath.Join(netDir, "wlan0"), 0o755)
	_ = os.WriteFile(filepath.Join(netDir, "wlan0", "operstate"), []byte("up\n"), 0o644)
	if !IsUnmeteredNetwork(netDir) {
		t.Fatal("expected unmetered wlan0 Wi-Fi link to allow trickle hard-example upload")
	}
}

func TestCgroupsThermalAndDriftCircuitBreaker(t *testing.T) {
	tmp := t.TempDir()
	slice := filepath.Join(tmp, "cgroup_slice")
	procDir := filepath.Join(tmp, "proc")
	thermDir := filepath.Join(tmp, "therm")
	_ = os.MkdirAll(procDir, 0o755)
	_ = os.MkdirAll(thermDir, 0o755)

	cfg := CgroupConfig{
		SlicePath:     slice,
		ProcPath:      procDir,
		ThermalGlob:   filepath.Join(thermDir, "temp*"),
		MemoryMaxMB:   2048,
		MemoryHighPct: 90,
		CPUQuotaPct:   80,
		ThermalWarnC:  78.0,
		ThermalCritC:  85.0,
	}
	if err := EnsureCgroupV2(cfg); err != nil {
		t.Fatalf("EnsureCgroupV2: %v", err)
	}
	memMaxRaw, _ := os.ReadFile(filepath.Join(slice, "memory.max"))
	if strings.TrimSpace(string(memMaxRaw)) != "2147483648" {
		t.Fatalf("unexpected memory.max: %s", string(memMaxRaw))
	}

	// Verify graceful batch-size degradation prior to critical OOM/thermal rollback (82% RAM / 79°C).
	_ = os.WriteFile(filepath.Join(procDir, "meminfo"), []byte("MemTotal:       1000000 kB\nMemAvailable:    180000 kB\n"), 0o644)
	_ = os.WriteFile(filepath.Join(thermDir, "temp0"), []byte("79000\n"), 0o644)
	hwDeg := SampleHardwareHealth(cfg)
	wdDeg := NewDriftWatchdog(DefaultDriftConfig(), BaselineDistribution())
	decDeg := wdDeg.Evaluate(hwDeg)
	if decDeg.ShouldRollback || decDeg.RecommendedBatchSize != 1 || decDeg.DegradeAction != "reduce_batch_size" {
		t.Fatalf("expected graceful batch_size=1 degradation before critical rollback, got %+v", decDeg)
	}

	// Simulate unified memory OOM pressure (92% used) + high temperature (87.5°C).
	_ = os.WriteFile(filepath.Join(procDir, "meminfo"), []byte("MemTotal:       1000000 kB\nMemAvailable:     80000 kB\n"), 0o644)
	_ = os.WriteFile(filepath.Join(thermDir, "temp0"), []byte("87500\n"), 0o644)

	hw := SampleHardwareHealth(cfg)
	if !hw.OOMRisk || !hw.ThermalCritical {
		t.Fatalf("expected OOMRisk=true and ThermalCritical=true, got %+v", hw)
	}

	wd := NewDriftWatchdog(DefaultDriftConfig(), BaselineDistribution())
	dec := wd.Evaluate(hw)
	if !dec.ShouldRollback {
		t.Fatalf("expected circuit breaker to trip on thermal/OOM criticality: %+v", dec)
	}

	// Normal thermal + memory, test optical KL drift breach + HTTP /infer handler.
	_ = os.WriteFile(filepath.Join(procDir, "meminfo"), []byte("MemTotal:       1000000 kB\nMemAvailable:    500000 kB\n"), 0o644)
	_ = os.WriteFile(filepath.Join(thermDir, "temp0"), []byte("54000\n"), 0o644)

	sm, _ := NewSlotManager(tmp)
	st, _ := OpenStore(filepath.Join(tmp, "wal"))
	defer st.Close()
	v1 := []byte("MODEL_V1_GOLDEN")
	s1 := sha256.Sum256(v1)
	_, _ = sm.StageAndActivate(ArtifactManifest{ModelName: "cam-vision", Tag: "v1.0", SHA256: hex.EncodeToString(s1[:])}, v1, "")
	v2 := []byte("MODEL_V2_DRIFTED")
	s2 := sha256.Sum256(v2)
	_, _ = sm.StageAndActivate(ArtifactManifest{ModelName: "cam-vision", Tag: "v2.0", SHA256: hex.EncodeToString(s2[:])}, v2, "")

	rm := NewRuntimeManager("jetson-test", cfg, sm, wd, st)
	rm.activeModel = "cam-vision"
	rm.activeTag = "v2.0"
	handler := rm.Handler()

	// Feed 10 drifted bucket-200 low-confidence samples via real HTTP POST /infer.
	for i := 0; i < 10; i++ {
		body := strings.NewReader(`{"feature_bucket":200,"confidence":0.25,"latency_ms":12.4,"phash":"aa11bb22cc33dd44"}`)
		req := httptest.NewRequest(http.MethodPost, "/infer", body)
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)
		if rr.Code != 200 {
			t.Fatalf("POST /infer status=%d", rr.Code)
		}
	}

	// Verify automatic local rollback occurred back to v1.0 and recorded an incident + hard example.
	if mf := sm.LoadManifest("cam-vision"); mf.ActiveTag != "v1.0" || mf.RollbackCount != 1 {
		t.Fatalf("expected circuit breaker rollback to v1.0, got manifest %+v", mf)
	}
	if incs, _ := st.PendingIncidents(); len(incs) == 0 {
		t.Fatal("expected rollback incident logged to SQLite WAL")
	}
}

func TestMultiSiliconHardwareAutoProbe(t *testing.T) {
	// 1. Jetson Orin + llama.cpp GGUF
	jetson := ProbeHardware(mockFS{
		files: map[string]string{
			"/dev/nvhost-ctrl":       "",
			"/proc/device-tree/model": "NVIDIA Jetson AGX Orin Developer Kit",
		},
		bins: map[string]bool{"trtexec": true, "llama-server": true},
	})
	if jetson.HWClass != "jetson_orin" || jetson.PreferredFormat != "tensorrt" || !jetson.SupportsGGUF || !jetson.SupportsLoRASwap {
		t.Fatalf("unexpected Jetson Orin probe result: %+v", jetson)
	}

	// 2. Raspberry Pi 5 + Hailo-8L
	hailo := ProbeHardware(mockFS{
		files: map[string]string{
			"/dev/hailo0":             "",
			"/proc/device-tree/model": "Raspberry Pi 5 Model B Rev 1.0",
		},
	})
	if hailo.HWClass != "rpi5" || hailo.PreferredFormat != "hef" {
		t.Fatalf("unexpected Hailo-8 probe result: %+v", hailo)
	}

	// 3. Rockchip RK3588
	rk := ProbeHardware(mockFS{
		files: map[string]string{"/dev/rknpu": ""},
	})
	if rk.HWClass != "rk3588" || rk.PreferredFormat != "rknn" {
		t.Fatalf("unexpected RK3588 probe result: %+v", rk)
	}

	// 4. Google Coral Edge TPU
	coral := ProbeHardware(mockFS{
		files: map[string]string{"/dev/apex_0": ""},
	})
	if coral.HWClass != "coral" || coral.PreferredFormat != "tflite" {
		t.Fatalf("unexpected Coral probe result: %+v", coral)
	}

	// 5. Intel OpenVINO x86_64 + MLC-LLM
	ov := ProbeHardware(mockFS{
		files: map[string]string{"/dev/dri/renderD128": ""},
		bins:  map[string]bool{"mlc_llm": true},
	})
	if !ov.SupportsMLC || !ov.SupportsLoRASwap || !ov.SupportsVLA {
		t.Fatalf("unexpected OpenVINO + MLC probe result: %+v", ov)
	}

	// 6. Apple Silicon / CoreML
	apple := ProbeHardware(mockFS{
		files: map[string]string{"/System/Library/Frameworks/CoreML.framework": ""},
		bins:  map[string]bool{"trtllm-build": true},
	})
	if apple.PreferredFormat != "coreml" || !apple.SupportsTRTLLM {
		t.Fatalf("unexpected Apple CoreML + TRT-LLM probe result: %+v", apple)
	}
}

func TestBSDiff4CorruptHeaderSafety(t *testing.T) {
	// Valid header magic but malicious huge newSize should fail safely without OOM panic.
	buf := make([]byte, 32)
	copy(buf[:8], bsdiffMagic)
	binary.LittleEndian.PutUint64(buf[8:16], 10)
	binary.LittleEndian.PutUint64(buf[16:24], 10)
	binary.LittleEndian.PutUint64(buf[24:32], uint64(maxPatchOutBytes)+100)
	if _, err := ApplyBSDiff4Patch([]byte("abc"), buf); err == nil {
		t.Fatal("expected defensive guard to reject oversized bsdiff4 header")
	}
}
