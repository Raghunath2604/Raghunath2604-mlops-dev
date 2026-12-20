package main

import (
	"os"
	"testing"
)

func TestSQLiteWALAutoVacuumAndDiskReclaim(t *testing.T) {
	tmp := t.TempDir()
	st, err := OpenStore(tmp)
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	mode, err := st.AutoVacuumMode()
	if err != nil {
		t.Fatal(err)
	}
	if mode != 2 {
		t.Fatalf("expected auto_vacuum=INCREMENTAL (2), got %d", mode)
	}
	for i := 0; i < 30; i++ {
		if err := st.QueueEvent("heartbeat", map[string]interface{}{"seq": i, "pad": "offline-telemetry-buffer"}); err != nil {
			t.Fatal(err)
		}
	}
	st.ReclaimDiskSpace()
	n, err := st.CountEvents()
	if err != nil || n != 30 {
		t.Fatalf("expected 30 buffered offline events preserved, got %d (%v)", n, err)
	}
}

func TestDriftCalibrationMinimumSampleValidation(t *testing.T) {
	cfg := DefaultDriftConfig()
	cfg.MinSamplesForDrift = 20
	wd := NewDriftWatchdog(cfg, BaselineDistribution())
	hw := SampleHardwareHealth(DefaultCgroupConfig())

	// Even wildly shifted bucket with only 5 samples (<20) must NOT fire a false-positive KL rollback storm.
	for i := 0; i < 5; i++ {
		wd.Observe(250, 0.95, 10.0)
	}
	decWarm := wd.Evaluate(hw)
	if decWarm.ShouldRollback || decWarm.CalibrationStatus != "warming_up" {
		t.Fatalf("expected warming_up without false rollback under min samples, got %+v", decWarm)
	}

	// Once statistically calibrated (>=20 samples), sustained KL divergence breach fires rollback.
	for i := 0; i < 16; i++ {
		wd.Observe(250, 0.95, 10.0)
	}
	decCal := wd.Evaluate(hw)
	if !decCal.ShouldRollback || decCal.CalibrationStatus != "calibrated" {
		t.Fatalf("expected calibrated KL rollback after >=20 samples, got %+v", decCal)
	}
}

func TestHardwareProbeDegradationWarnings(t *testing.T) {
	// Jetson device node present without trtexec/tensorrt driver must emit explicit warning.
	fsJetsonMissing := hardeningMockFS{
		exists: map[string]bool{"/dev/nvhost-ctrl": true},
		files:  map[string][]byte{"/proc/device-tree/model": []byte("NVIDIA Jetson Orin Nano")},
		bins:   map[string]bool{},
	}
	p := ProbeHardware(fsJetsonMissing)
	if !p.RuntimeDegraded || len(p.Warnings) == 0 || p.PrecisionFallback == "" {
		t.Fatalf("expected RuntimeDegraded warning when Jetson lacks trtexec, got %+v", p)
	}

	// Healthy CPU-only node explicitly records CPU fallback.
	fsCPU := hardeningMockFS{
		exists: map[string]bool{},
		files:  map[string][]byte{},
		bins:   map[string]bool{},
	}
	pCPU := ProbeHardware(fsCPU)
	if !pCPU.RuntimeDegraded || len(pCPU.Warnings) == 0 {
		t.Fatalf("expected explicit CPU fallback warning when no accelerator detected, got %+v", pCPU)
	}
	if _, err := os.Stat(t.TempDir()); err != nil {
		t.Fatal(err)
	}
}
