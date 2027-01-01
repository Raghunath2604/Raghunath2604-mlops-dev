package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestParseNvidiaXidLines(t *testing.T) {
	sample := strings.Join([]string{
		"Jan  1 02:00:01 edge kernel: eth0: link up",
		"Jan  1 02:00:05 edge kernel: NVRM: Xid (PCI:0000:01:00): 79, pid='<unknown>', GPU has fallen off the bus.",
		"Jan  1 02:00:09 edge kernel: NVRM: Xid (PCI:0000:01:00): 48, An uncorrectable double bit error (DBE) has been detected",
		"Jan  1 02:00:12 edge kernel: NVRM: Xid (PCI:0000:01:00): 31, Ch 00000010, engmask 00000101",
	}, "\n")

	faults := ParseNvidiaXidLines(sample)
	if len(faults) != 3 {
		t.Fatalf("expected 3 Xid faults, got %d: %+v", len(faults), faults)
	}
	if faults[0].Code != 79 || faults[0].Category != "gpu_fallen_off_bus" || faults[0].Severity != "critical" {
		t.Fatalf("unexpected fault[0]: %+v", faults[0])
	}
	if faults[1].Code != 48 || faults[1].Severity != "critical" {
		t.Fatalf("unexpected fault[1]: %+v", faults[1])
	}
	if faults[2].Code != 31 || faults[2].Severity != "warning" {
		t.Fatalf("unexpected fault[2]: %+v", faults[2])
	}
}

func TestPrometheusMetricsAndDiagnosticsEndpoints(t *testing.T) {
	sm, err := NewSlotManager(t.TempDir())
	if err != nil {
		t.Fatalf("NewSlotManager: %v", err)
	}
	wd := NewDriftWatchdog(DefaultDriftConfig(), BaselineDistribution())
	wd.Observe(128, 0.92, 11.5)
	rm := NewRuntimeManager("edge-prom-01", DefaultCgroupConfig(), sm, wd, nil)
	rm.SetActive("vision", "v1.2", "A", "")

	h := rm.Handler()

	// Scrape /metrics
	req := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("/metrics status=%d", rec.Code)
	}
	body := rec.Body.String()
	for _, want := range []string{
		"mlops_agent_up 1",
		"mlops_inference_latency_ms{quantile=\"0.95\"}",
		"mlops_inference_fps",
		"mlops_drift_kl_score",
		"mlops_model_info{device_id=\"edge-prom-01\",model=\"vision\",tag=\"v1.2\",slot=\"A\"} 1",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("/metrics missing %q in:\n%s", want, body)
		}
	}

	// Scrape /diagnostics
	dReq := httptest.NewRequest(http.MethodGet, "/diagnostics", nil)
	dRec := httptest.NewRecorder()
	h.ServeHTTP(dRec, dReq)
	if dRec.Code != http.StatusOK || !strings.Contains(dRec.Body.String(), `"gpu_faults"`) {
		t.Fatalf("/diagnostics status=%d body=%s", dRec.Code, dRec.Body.String())
	}
}
