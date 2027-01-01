package main

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestFlightRecorderPrePostFreezeAndRingCap(t *testing.T) {
	stateDir := t.TempDir()
	st, err := OpenStore(stateDir)
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()

	fr := NewFlightRecorder("dev-fr-01", stateDir, st)
	base := time.Now().UnixMilli() - 12000

	// Feed 6 seconds of healthy frames.
	for i := 0; i < 6; i++ {
		fr.Record(FlightFrame{
			TimestampMS:  base + int64(i*1000),
			FrameID:      "ok",
			ModelName:    "defect",
			ModelTag:     "v1.0",
			Confidence:   0.92,
			LatencyMs:    4.2,
			SensorStatus: "ok",
		})
	}
	// Trigger low-confidence anomaly (< 0.65) at t=+6s.
	fr.Record(FlightFrame{
		TimestampMS:  base + 6000,
		FrameID:      "dip",
		ModelName:    "defect",
		ModelTag:     "v1.0",
		Confidence:   0.41,
		LatencyMs:    6.8,
		SensorStatus: "ok",
		ClipBytes:    []byte("frame-thumb-bytes"),
	})
	// Feed post-event frames up to +12s so +5s window closes cleanly.
	var emitted []FlightClip
	for i := 7; i <= 12; i++ {
		emitted = append(emitted, fr.Record(FlightFrame{
			TimestampMS:  base + int64(i*1000),
			FrameID:      "post",
			ModelName:    "defect",
			ModelTag:     "v1.0",
			Confidence:   0.89,
			LatencyMs:    4.5,
			SensorStatus: "ok",
		})...)
	}
	if len(emitted) != 1 {
		t.Fatalf("expected 1 frozen flight clip, got %d", len(emitted))
	}
	if emitted[0].TriggerReason != "low_confidence" || emitted[0].FrameCount < 8 {
		t.Fatalf("unexpected clip metadata: %+v", emitted[0])
	}
	samples, err := st.PendingHardExamples(10)
	if err != nil || len(samples) != 1 || !strings.HasPrefix(samples[0].PHash, "flight-") {
		t.Fatalf("expected frozen clip queued in SQLite WAL hard_examples, got %+v err=%v", samples, err)
	}

	// Verify rollback trigger freezes clip immediately.
	rb := fr.TriggerRollback("defect", "v2.0", strings.Repeat("a", 64), "kl_spike")
	if !strings.HasPrefix(rb.TriggerReason, "watchdog_rollback:") || len(rb.ClipSHA256) != 64 {
		t.Fatalf("unexpected rollback clip: %+v", rb)
	}

	// Verify RAM ring byte cap bounds memory usage strictly.
	fr.maxRAMBytes = 1024
	for i := 0; i < 20; i++ {
		fr.Record(FlightFrame{TimestampMS: base + int64(20000+i*100), FrameID: "big", Confidence: 0.9, ClipBytes: bytes.Repeat([]byte("X"), 300)})
	}
	if _, used := fr.BufferedStats(); used > 1024 {
		t.Fatalf("RAM ring buffer exceeded cap: used=%d > 1024", used)
	}
}

func TestShadowCohortAndChampionChallengerEval(t *testing.T) {
	// Deterministic bucketing across repeated checks.
	a := IsInShadowCohort("exp-v2", "jetson-042", 25)
	b := IsInShadowCohort("exp-v2", "jetson-042", 25)
	if a != b {
		t.Fatalf("cohort assignment must be deterministic")
	}
	if IsInShadowCohort("exp-v2", "jetson-042", 0) || !IsInShadowCohort("exp-v2", "jetson-042", 100) {
		t.Fatalf("edge cohort percentages broken")
	}

	sess, err := NewShadowSession("exp-v2", "v1.0", "v2.0", ShadowThresholds{MinSamples: 20}, 200)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 25; i++ {
		sess.Observe(ShadowSample{
			ChampionClass:      1,
			ChampionConfidence: 0.92,
			ChampionLatencyMs:  5.0,
			ChallengerClass:    1,
			ChallengerConf:     0.90,
			ChallengerLatMs:    5.4,
		})
	}
	passRep := sess.Report(0.08)
	if passRep.Evaluation.Verdict != "pass" {
		t.Fatalf("expected pass verdict, got %+v", passRep)
	}

	// Degraded challenger must trigger rollback verdict.
	badSess, _ := NewShadowSession("exp-v2-bad", "v1.0", "v2.1", ShadowThresholds{MinSamples: 20}, 200)
	for i := 0; i < 25; i++ {
		badSess.Observe(ShadowSample{
			ChampionClass:      1,
			ChampionConfidence: 0.91,
			ChampionLatencyMs:  5.0,
			ChallengerClass:    2,
			ChallengerConf:     0.60,
			ChallengerLatMs:    12.0,
		})
	}
	badRep := badSess.Report(0.65)
	if badRep.Evaluation.Verdict != "rollback" || len(badRep.Evaluation.Reasons) < 3 {
		t.Fatalf("expected rollback verdict with reasons, got %+v", badRep)
	}
}

func TestFederatedLoRAEncryptionAndSiteCalibration(t *testing.T) {
	confs := []float64{0.82, 0.85, 0.79, 0.91, 0.88, 0.75, 0.93, 0.84, 0.80, 0.89, 0.77, 0.86}
	cal, err := CalibrateSiteThresholds(confs, 0.30, 0.90)
	if err != nil {
		t.Fatal(err)
	}
	if cal.SampleCount != len(confs) || cal.RecommendedThreshold < 0.30 || cal.RecommendedThreshold > 0.90 {
		t.Fatalf("unexpected calibration: %+v", cal)
	}
	var sum int32
	for _, b := range cal.BucketHistogram {
		sum += b
	}
	if sum != 10000 {
		t.Fatalf("expected histogram normalized to 10000, got %d", sum)
	}

	aesKey := make([]byte, 32)
	_, _ = rand.Read(aesKey)
	rawDelta := []byte("LORA_ADAPTER_DELTA_SITE_B_LIGHTING_SAFE_TENSORS")
	pkg, err := PackageEncryptedLoRADelta("dev-site-b", "yolov8s-defect", "v1.0", "lora-site-b", rawDelta, aesKey, cal)
	if err != nil {
		t.Fatal(err)
	}
	sealed, err := base64.StdEncoding.DecodeString(pkg.CipherEnvelopeB64)
	if err != nil {
		t.Fatal(err)
	}
	// Ensure plaintext delta is not exposed inside ciphertext envelope.
	if bytes.Contains(sealed, rawDelta) {
		t.Fatalf("plaintext LoRA delta leaked into envelope")
	}
	dec, err := DecryptModelAtRest(sealed, aesKey, []byte(pkg.AAD))
	if err != nil || !bytes.Equal(dec, rawDelta) {
		t.Fatalf("round-trip decryption failed: %v", err)
	}
	if _, err := DecryptModelAtRest(sealed, aesKey, []byte("wrong-aad")); err == nil {
		t.Fatalf("expected AAD mismatch rejection")
	}
}

func TestTimeTravelIncidentReplayBundle(t *testing.T) {
	stateDir := t.TempDir()
	inc := IncidentRecord{
		ID:            7,
		DeviceID:      "jetson-line-04",
		ModelName:     "pcb-qa",
		FromTag:       "v2.0",
		ToTag:         "v1.9",
		TriggerReason: "kl_divergence_spike",
		RollbackMs:    184.2,
		KLScore:       0.84,
		TempPeakC:     67.4,
		MemUsedPct:    71.2,
		CreatedAt:     "2027-01-01T02:14:00Z",
	}
	prof := SiliconProfile{
		HWClass:             "jetson_orin",
		Arch:                "arm64",
		BoardModel:          "NVIDIA Jetson Orin NX",
		DriverVersions:      map[string]string{"l4t": "36.3.0", "cuda": "12.2"},
		HardwareFingerprint: "fp-orin-abc123",
	}
	clip := &FlightClip{ClipID: "clip-01", ClipSHA256: strings.Repeat("b", 64)}
	bundle, outPath, err := BuildAndSaveReplayBundle(stateDir, inc, strings.Repeat("c", 64), prof, clip)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(outPath); err != nil {
		t.Fatalf("replay bundle file missing: %v", err)
	}
	if !strings.Contains(bundle.MujocoLiveURL, "live.mujoco.org") || !strings.Contains(bundle.MujocoLiveURL, "bench_twin.xml") {
		t.Fatalf("unexpected MuJoCo replay URL: %s", bundle.MujocoLiveURL)
	}
	if computeReplaySHA256(bundle) != bundle.ReplaySHA256 || len(bundle.ReplaySHA256) != 64 {
		t.Fatalf("replay digest mismatch")
	}
	// Verify hex validity of digest.
	if _, err := hex.DecodeString(bundle.ReplaySHA256); err != nil {
		t.Fatalf("invalid hex replay digest: %v", err)
	}
	list, err := ListReplayBundles(stateDir)
	if err != nil || len(list) != 1 || filepath.Ext(outPath) != ".json" {
		t.Fatalf("ListReplayBundles unexpected: %+v err=%v", list, err)
	}
}
