package main

import (
	"testing"
	"time"
)

func TestFinOpsCellularCapDeferAndRollover(t *testing.T) {
	dir := t.TempDir()
	cfg := FinOpsConfig{
		MonthlyCapMB: 10,
		WarnPct:      80,
		DeferBulk:    true,
	}
	m, err := OpenFinOpsMeter(dir, cfg)
	if err != nil {
		t.Fatal(err)
	}
	jan := time.Date(2027, 1, 15, 12, 0, 0, 0, time.UTC)

	// 1. Unmetered Wi-Fi always allows bulk uploads.
	if d := m.AllowUpload("hard_example", 5*1024*1024, false, jan); !d.Allowed || d.Reason != "unmetered_link" {
		t.Fatalf("expected unmetered allow, got %+v", d)
	}

	// 2. Metered cellular defers bulk payloads by default.
	if d := m.AllowUpload("flight_clip", 2*1024*1024, true, jan); d.Allowed || d.Reason != "deferred_bulk_on_cellular" {
		t.Fatalf("expected bulk deferral on cellular, got %+v", d)
	}

	// 3. Critical safety telemetry always bypasses cellular deferral & caps.
	m.RecordTransfer(11*1024*1024, 0, true, jan) // over 10 MB cap
	if d := m.AllowUpload("rollback", 1024, true, jan); !d.Allowed || d.Reason != "critical_safety_bypass" || !d.WarnThreshold {
		t.Fatalf("expected critical bypass with warn flag, got %+v", d)
	}

	// 4. Even with DeferBulk=false, exceeding monthly cap blocks non-critical uploads.
	cfg2 := FinOpsConfig{MonthlyCapMB: 10, WarnPct: 80, DeferBulk: false}
	m2, err := OpenFinOpsMeter(dir, cfg2)
	if err != nil {
		t.Fatal(err)
	}
	if d := m2.AllowUpload("debug_log", 1024, true, jan); d.Allowed {
		t.Fatalf("expected cap exceeded block, got %+v", d)
	}

	// 5. Rolling into next UTC month resets usage counters cleanly.
	feb := time.Date(2027, 2, 1, 0, 5, 0, 0, time.UTC)
	if d := m2.AllowUpload("debug_log", 1024, true, feb); !d.Allowed || d.UsedMB != 0 {
		t.Fatalf("expected clean February rollover, got %+v", d)
	}
	snap := m2.Snapshot(feb)
	if snap.MonthUTC != "2027-02" || snap.CellularTxBytes != 0 {
		t.Fatalf("unexpected rollover snapshot: %+v", snap)
	}
}
