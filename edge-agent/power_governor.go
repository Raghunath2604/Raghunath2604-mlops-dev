package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// GovernorConfig defines thermal, battery, and CPU load thresholds that must be satisfied
// before executing heavy OTA swaps or on-device runtime warmups/compilations.
type GovernorConfig struct {
	MaxTempC         float64 `json:"max_temp_c"`
	MinBatteryPct    float64 `json:"min_battery_pct"`
	MaxCPUPct        float64 `json:"max_cpu_pct"`
	RequireCharging  bool    `json:"require_charging"`
	RequireDocked    bool    `json:"require_docked"`
	RequireIdle      bool    `json:"require_idle"`
	RequireUnmetered bool    `json:"require_unmetered"`
}

// GovernorDecision captures the deterministic execution gate outcome and machine-readable reasons.
type GovernorDecision struct {
	Allowed bool     `json:"allowed"`
	Action  string   `json:"action"` // proceed | defer
	Reasons []string `json:"reasons,omitempty"`
}

// DefaultGovernorConfig reads optional env overrides with safe industrial defaults:
// SoC temp < 70°C, battery >= 25% when discharging, CPU load < 85%.
func DefaultGovernorConfig() GovernorConfig {
	cfg := GovernorConfig{
		MaxTempC:      70.0,
		MinBatteryPct: 25.0,
		MaxCPUPct:     85.0,
	}
	if v := parseFloatEnv("MLOPS_GOV_MAX_TEMP_C"); v > 0 {
		cfg.MaxTempC = v
	}
	if v := parseFloatEnv("MLOPS_GOV_MIN_BATTERY_PCT"); v >= 0 && strings.TrimSpace(os.Getenv("MLOPS_GOV_MIN_BATTERY_PCT")) != "" {
		cfg.MinBatteryPct = v
	}
	if v := parseFloatEnv("MLOPS_GOV_MAX_CPU_PCT"); v > 0 {
		cfg.MaxCPUPct = v
	}
	cfg.RequireCharging = strings.EqualFold(os.Getenv("MLOPS_GOV_REQUIRE_CHARGING"), "true")
	cfg.RequireDocked = strings.EqualFold(os.Getenv("MLOPS_GOV_REQUIRE_DOCKED"), "true")
	cfg.RequireIdle = strings.EqualFold(os.Getenv("MLOPS_GOV_REQUIRE_IDLE"), "true")
	cfg.RequireUnmetered = strings.EqualFold(os.Getenv("MLOPS_GOV_REQUIRE_UNMETERED"), "true")
	return cfg
}

func parseFloatEnv(key string) float64 {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return 0
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return 0
	}
	return v
}

// ReadPowerState reads Linux /sys/class/power_supply/* entries (or a test directory).
// Never fabricates 100% battery on mains-only IPCs: returns HasBatteryInfo=false when no Battery entry exists.
func ReadPowerState(powerSupplyDir string) DevicePowerState {
	st := DevicePowerState{
		Idle: true,
	}
	if strings.TrimSpace(powerSupplyDir) == "" {
		powerSupplyDir = "/sys/class/power_supply"
	}
	if strings.EqualFold(os.Getenv("MLOPS_DOCKED"), "true") {
		st.Docked = true
		st.Charging = true
	}
	if dockFile := strings.TrimSpace(os.Getenv("MLOPS_DOCK_FILE")); dockFile != "" {
		if b, err := os.ReadFile(dockFile); err == nil {
			val := strings.TrimSpace(string(b))
			if val == "1" || strings.EqualFold(val, "true") || strings.EqualFold(val, "docked") {
				st.Docked = true
			}
		}
	}

	entries, err := os.ReadDir(powerSupplyDir)
	if err != nil {
		return st
	}
	hasACOnline := false
	for _, ent := range entries {
		dir := filepath.Join(powerSupplyDir, ent.Name())
		typBytes, terr := os.ReadFile(filepath.Join(dir, "type"))
		if terr != nil {
			continue
		}
		typ := strings.TrimSpace(string(typBytes))
		switch {
		case strings.EqualFold(typ, "Battery"):
			capBytes, cerr := os.ReadFile(filepath.Join(dir, "capacity"))
			if cerr == nil {
				if pct, perr := strconv.ParseFloat(strings.TrimSpace(string(capBytes)), 64); perr == nil && pct >= 0 && pct <= 100 {
					if !st.HasBatteryInfo || pct < st.BatteryPct {
						st.BatteryPct = pct
					}
					st.HasBatteryInfo = true
				}
			}
			if statusBytes, serr := os.ReadFile(filepath.Join(dir, "status")); serr == nil {
				status := strings.TrimSpace(string(statusBytes))
				if strings.EqualFold(status, "Charging") || strings.EqualFold(status, "Full") {
					st.Charging = true
				}
			}
		case strings.EqualFold(typ, "Mains") || strings.EqualFold(typ, "USB"):
			if onBytes, oerr := os.ReadFile(filepath.Join(dir, "online")); oerr == nil {
				if strings.TrimSpace(string(onBytes)) == "1" {
					hasACOnline = true
				}
			}
		}
	}
	if hasACOnline {
		st.Charging = true
	}
	return st
}

// EvaluateExecutionGovernor enforces thermal, battery/AC, CPU load, and fleet rollout policy
// before performing heavy model swaps or on-device compilation work.
func EvaluateExecutionGovernor(snap HardwareHealthSnapshot, power DevicePowerState, cfg GovernorConfig) GovernorDecision {
	var reasons []string

	if cfg.MaxTempC > 0 && snap.TempPeakC >= 0 && snap.TempPeakC >= cfg.MaxTempC {
		reasons = append(reasons, fmt.Sprintf("deferred_thermal:%.1fC>=%.1fC", snap.TempPeakC, cfg.MaxTempC))
	}
	if cfg.MinBatteryPct > 0 && power.HasBatteryInfo && !power.Charging && !power.Docked && power.BatteryPct < cfg.MinBatteryPct {
		reasons = append(reasons, fmt.Sprintf("deferred_battery:%.0f%%<%.0f%%", power.BatteryPct, cfg.MinBatteryPct))
	}
	if cfg.MaxCPUPct > 0 && snap.CPUUsedPct >= cfg.MaxCPUPct {
		reasons = append(reasons, fmt.Sprintf("deferred_cpu_load:%.1f%%>=%.1f%%", snap.CPUUsedPct, cfg.MaxCPUPct))
	}

	// Reuse existing fleet rollout policy evaluator without duplicating rules.
	pol := RolloutPolicy{
		RequireCharging:  cfg.RequireCharging,
		RequireDocked:    cfg.RequireDocked,
		RequireIdle:      cfg.RequireIdle,
		RequireUnmetered: cfg.RequireUnmetered,
	}
	if ok, polReasons := EvaluateRolloutPolicy(power, pol); !ok {
		reasons = append(reasons, polReasons...)
	}

	if len(reasons) > 0 {
		return GovernorDecision{Allowed: false, Action: "defer", Reasons: reasons}
	}
	return GovernorDecision{Allowed: true, Action: "proceed"}
}
