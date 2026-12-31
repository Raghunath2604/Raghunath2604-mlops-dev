package main

import "fmt"

// ShadowEvalInput holds paired Slot A vs Slot B telemetry samples for semantic safety gating.
type ShadowEvalInput struct {
	SampleCount       int     `json:"sample_count"`
	SlotAConfidence   float64 `json:"slot_a_conf"`
	SlotBConfidence   float64 `json:"slot_b_conf"`
	SlotAP95Ms        float64 `json:"slot_a_p95_ms"`
	SlotBP95Ms        float64 `json:"slot_b_p95_ms"`
	KLDivergence      float64 `json:"kl_divergence"`
	ClassMismatchRate float64 `json:"class_mismatch_rate"`
}

// ShadowThresholds defines strict semantic drift & latency guardrails before promoting Slot B.
type ShadowThresholds struct {
	MinSamples           int     `json:"min_samples"`
	MaxConfidenceDrop    float64 `json:"max_confidence_drop"`
	MaxKLDivergence      float64 `json:"max_kl_divergence"`
	MaxP95Ratio          float64 `json:"max_p95_ratio"`
	MaxClassMismatchRate float64 `json:"max_class_mismatch_rate"`
}

// ShadowEvalResult captures deterministic shadow-mode decision and failing signals.
type ShadowEvalResult struct {
	Verdict        string   `json:"verdict"` // pass | hold | rollback
	ConfidenceDrop float64  `json:"confidence_drop"`
	P95Ratio       float64  `json:"p95_ratio"`
	Reasons        []string `json:"reasons,omitempty"`
}

// EvaluateShadowDiff checks Slot B output quality against live Slot A without crashing or serving bad predictions.
func EvaluateShadowDiff(in ShadowEvalInput, thr ShadowThresholds) ShadowEvalResult {
	if thr.MinSamples <= 0 {
		thr.MinSamples = 20
	}
	if thr.MaxConfidenceDrop <= 0 {
		thr.MaxConfidenceDrop = 0.08
	}
	if thr.MaxKLDivergence <= 0 {
		thr.MaxKLDivergence = 0.45
	}
	if thr.MaxP95Ratio <= 0 {
		thr.MaxP95Ratio = 1.35
	}
	if thr.MaxClassMismatchRate <= 0 {
		thr.MaxClassMismatchRate = 0.15
	}

	drop := in.SlotAConfidence - in.SlotBConfidence
	ratio := 1.0
	if in.SlotAP95Ms > 0 {
		ratio = in.SlotBP95Ms / in.SlotAP95Ms
	}
	res := ShadowEvalResult{
		Verdict:        "pass",
		ConfidenceDrop: drop,
		P95Ratio:       ratio,
	}
	if in.SampleCount < thr.MinSamples {
		res.Verdict = "hold"
		res.Reasons = append(res.Reasons, fmt.Sprintf("insufficient_samples:%d<%d", in.SampleCount, thr.MinSamples))
		return res
	}
	if drop > thr.MaxConfidenceDrop {
		res.Reasons = append(res.Reasons, fmt.Sprintf("confidence_drop:%.3f>%.3f", drop, thr.MaxConfidenceDrop))
	}
	if in.KLDivergence > thr.MaxKLDivergence {
		res.Reasons = append(res.Reasons, fmt.Sprintf("kl_divergence:%.3f>%.3f", in.KLDivergence, thr.MaxKLDivergence))
	}
	if in.SlotAP95Ms > 0 && ratio > thr.MaxP95Ratio {
		res.Reasons = append(res.Reasons, fmt.Sprintf("p95_ratio:%.2f>%.2f", ratio, thr.MaxP95Ratio))
	}
	if in.ClassMismatchRate > thr.MaxClassMismatchRate {
		res.Reasons = append(res.Reasons, fmt.Sprintf("class_mismatch:%.3f>%.3f", in.ClassMismatchRate, thr.MaxClassMismatchRate))
	}
	if len(res.Reasons) > 0 {
		res.Verdict = "rollback"
	}
	return res
}

// DevicePowerState reports live robot/drone power, dock, idle, and network metering state.
type DevicePowerState struct {
	HasBatteryInfo bool
	BatteryPct     float64
	Charging       bool
	Docked         bool
	Idle           bool
	NetworkMetered bool
}

// RolloutPolicy controls when heavy OTA downloads may execute safely in the field.
type RolloutPolicy struct {
	RequireCharging  bool
	RequireDocked    bool
	RequireIdle      bool
	MinBatteryPct    float64
	RequireUnmetered bool
}

// EvaluateRolloutPolicy decides whether a device may pull a rollout immediately or must defer.
func EvaluateRolloutPolicy(st DevicePowerState, pol RolloutPolicy) (bool, []string) {
	var reasons []string
	if pol.RequireCharging && !st.Charging {
		reasons = append(reasons, "on_battery")
	}
	if pol.RequireDocked && !st.Docked {
		reasons = append(reasons, "undocked")
	}
	if pol.RequireIdle && !st.Idle {
		reasons = append(reasons, "busy_inference")
	}
	if pol.MinBatteryPct > 0 && st.HasBatteryInfo && st.BatteryPct < pol.MinBatteryPct {
		reasons = append(reasons, fmt.Sprintf("below_min_battery_%.0f%%", pol.MinBatteryPct))
	}
	if pol.RequireUnmetered && st.NetworkMetered {
		reasons = append(reasons, "metered_network")
	}
	return len(reasons) == 0, reasons
}
