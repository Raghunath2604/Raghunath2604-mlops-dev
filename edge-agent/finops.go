package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// FinOpsConfig sets per-device monthly cellular data caps and bulk deferral policies.
type FinOpsConfig struct {
	MonthlyCapMB int64 `json:"monthly_cap_mb"` // 0 = unlimited
	WarnPct      int   `json:"warn_pct"`
	DeferBulk    bool  `json:"defer_bulk_on_cellular"`
}

// DefaultFinOpsConfig reads MLOPS_CELLULAR_CAP_MB (e.g., 500 for max 500 MB/month on 4G SIM).
func DefaultFinOpsConfig() FinOpsConfig {
	cfg := FinOpsConfig{
		MonthlyCapMB: 0,
		WarnPct:      80,
		DeferBulk:    true,
	}
	if raw := strings.TrimSpace(os.Getenv("MLOPS_CELLULAR_CAP_MB")); raw != "" {
		if mb, err := strconv.ParseInt(raw, 10, 64); err == nil && mb >= 0 {
			cfg.MonthlyCapMB = mb
		}
	}
	if raw := strings.TrimSpace(os.Getenv("MLOPS_CELLULAR_WARN_PCT")); raw != "" {
		if pct, err := strconv.Atoi(raw); err == nil && pct > 0 && pct <= 100 {
			cfg.WarnPct = pct
		}
	}
	if raw := strings.TrimSpace(os.Getenv("MLOPS_CELLULAR_DEFER_BULK")); strings.EqualFold(raw, "false") || raw == "0" {
		cfg.DeferBulk = false
	}
	return cfg
}

// FinOpsState persists monthly metered cellular byte usage under <stateDir>/finops_usage.json.
type FinOpsState struct {
	MonthUTC            string `json:"month_utc"` // YYYY-MM
	CellularTxBytes     int64  `json:"cellular_tx_bytes"`
	CellularRxBytes     int64  `json:"cellular_rx_bytes"`
	UnmeteredTxBytes    int64  `json:"unmetered_tx_bytes"`
	ThrottledUploads    int64  `json:"throttled_uploads"`
	CriticalBypassCount int64  `json:"critical_bypass_count"`
}

// FinOpsDecision describes whether an outbound/inbound transfer may execute now.
type FinOpsDecision struct {
	Allowed       bool   `json:"allowed"`
	Reason        string `json:"reason"`
	WarnThreshold bool   `json:"warn_threshold,omitempty"`
	UsedMB        float64 `json:"used_mb"`
	CapMB         int64  `json:"cap_mb"`
}

// FinOpsMeter tracks monthly cellular bandwidth caps atomically across restarts.
type FinOpsMeter struct {
	mu    sync.Mutex
	path  string
	cfg   FinOpsConfig
	state FinOpsState
}

// OpenFinOpsMeter loads (or initializes) <stateDir>/finops_usage.json.
func OpenFinOpsMeter(stateDir string, cfg FinOpsConfig) (*FinOpsMeter, error) {
	if err := os.MkdirAll(stateDir, 0o755); err != nil {
		return nil, err
	}
	m := &FinOpsMeter{
		path: filepath.Join(stateDir, "finops_usage.json"),
		cfg:  cfg,
		state: FinOpsState{
			MonthUTC: time.Now().UTC().Format("2006-01"),
		},
	}
	if raw, err := os.ReadFile(m.path); err == nil {
		var loaded FinOpsState
		if json.Unmarshal(raw, &loaded) == nil && loaded.MonthUTC != "" {
			m.state = loaded
		}
	}
	return m, nil
}

func (m *FinOpsMeter) rollMonthLocked(now time.Time) {
	cur := now.UTC().Format("2006-01")
	if m.state.MonthUTC != cur {
		m.state = FinOpsState{MonthUTC: cur}
	}
}

func (m *FinOpsMeter) persistLocked() error {
	raw, err := json.MarshalIndent(m.state, "", "  ")
	if err != nil {
		return err
	}
	tmp := m.path + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	if _, err := f.Write(raw); err != nil {
		_ = f.Close()
		_ = os.Remove(tmp)
		return err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		_ = os.Remove(tmp)
		return err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, m.path)
}

func isCriticalCategory(cat string) bool {
	switch strings.ToLower(strings.TrimSpace(cat)) {
	case "critical", "heartbeat", "incident", "rollback", "health":
		return true
	default:
		return false
	}
}

// AllowUpload enforces monthly cellular caps and defers non-critical bulk payloads on metered links.
// Unmetered Wi-Fi/Ethernet always bursts freely. Critical safety telemetry always bypasses caps.
func (m *FinOpsMeter) AllowUpload(category string, sizeBytes int64, isMetered bool, now time.Time) FinOpsDecision {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.rollMonthLocked(now)

	usedBytes := m.state.CellularTxBytes + m.state.CellularRxBytes
	usedMB := float64(usedBytes) / (1024.0 * 1024.0)
	capBytes := m.cfg.MonthlyCapMB * 1024 * 1024
	warn := capBytes > 0 && usedBytes*100 >= capBytes*int64(m.cfg.WarnPct)

	if !isMetered {
		return FinOpsDecision{Allowed: true, Reason: "unmetered_link", WarnThreshold: warn, UsedMB: usedMB, CapMB: m.cfg.MonthlyCapMB}
	}
	if isCriticalCategory(category) {
		m.state.CriticalBypassCount++
		_ = m.persistLocked()
		return FinOpsDecision{Allowed: true, Reason: "critical_safety_bypass", WarnThreshold: warn, UsedMB: usedMB, CapMB: m.cfg.MonthlyCapMB}
	}
	if m.cfg.DeferBulk {
		m.state.ThrottledUploads++
		_ = m.persistLocked()
		return FinOpsDecision{Allowed: false, Reason: "deferred_bulk_on_cellular", WarnThreshold: warn, UsedMB: usedMB, CapMB: m.cfg.MonthlyCapMB}
	}
	if capBytes > 0 && usedBytes+sizeBytes > capBytes {
		m.state.ThrottledUploads++
		_ = m.persistLocked()
		return FinOpsDecision{
			Allowed:       false,
			Reason:        fmt.Sprintf("monthly_cellular_cap_exceeded:%.2fMB/%dMB", usedMB, m.cfg.MonthlyCapMB),
			WarnThreshold: true,
			UsedMB:        usedMB,
			CapMB:         m.cfg.MonthlyCapMB,
		}
	}
	return FinOpsDecision{Allowed: true, Reason: "within_cellular_budget", WarnThreshold: warn, UsedMB: usedMB, CapMB: m.cfg.MonthlyCapMB}
}

// RecordTransfer records actual transferred bytes (TX or RX) atomically.
func (m *FinOpsMeter) RecordTransfer(txBytes, rxBytes int64, isMetered bool, now time.Time) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.rollMonthLocked(now)
	if isMetered {
		if txBytes > 0 {
			m.state.CellularTxBytes += txBytes
		}
		if rxBytes > 0 {
			m.state.CellularRxBytes += rxBytes
		}
	} else if txBytes > 0 {
		m.state.UnmeteredTxBytes += txBytes
	}
	_ = m.persistLocked()
}

// Snapshot returns a point-in-time copy of monthly usage counters.
func (m *FinOpsMeter) Snapshot(now time.Time) FinOpsState {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.rollMonthLocked(now)
	return m.state
}
