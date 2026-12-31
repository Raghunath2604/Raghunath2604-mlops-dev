package main

import (
	"crypto/ed25519"
	"encoding/base64"
	"testing"
)

func TestEvaluateShadowDiff(t *testing.T) {
	thr := ShadowThresholds{MinSamples: 20, MaxConfidenceDrop: 0.08, MaxKLDivergence: 0.45, MaxP95Ratio: 1.35, MaxClassMismatchRate: 0.15}

	hold := EvaluateShadowDiff(ShadowEvalInput{SampleCount: 5, SlotAConfidence: 0.9, SlotBConfidence: 0.9}, thr)
	if hold.Verdict != "hold" {
		t.Fatalf("expected hold, got %s", hold.Verdict)
	}

	pass := EvaluateShadowDiff(ShadowEvalInput{SampleCount: 50, SlotAConfidence: 0.90, SlotBConfidence: 0.87, SlotAP95Ms: 10, SlotBP95Ms: 12, KLDivergence: 0.12, ClassMismatchRate: 0.04}, thr)
	if pass.Verdict != "pass" {
		t.Fatalf("expected pass, got %s (%v)", pass.Verdict, pass.Reasons)
	}

	rb := EvaluateShadowDiff(ShadowEvalInput{SampleCount: 50, SlotAConfidence: 0.91, SlotBConfidence: 0.72, SlotAP95Ms: 10, SlotBP95Ms: 16, KLDivergence: 0.62, ClassMismatchRate: 0.25}, thr)
	if rb.Verdict != "rollback" || len(rb.Reasons) < 4 {
		t.Fatalf("expected rollback with 4 reasons, got %s (%v)", rb.Verdict, rb.Reasons)
	}
}

func TestEvaluateRolloutPolicy(t *testing.T) {
	pol := RolloutPolicy{RequireCharging: true, RequireDocked: true, RequireIdle: true, MinBatteryPct: 40, RequireUnmetered: true}

	ok, reasons := EvaluateRolloutPolicy(DevicePowerState{HasBatteryInfo: true, BatteryPct: 85, Charging: true, Docked: true, Idle: true, NetworkMetered: false}, pol)
	if !ok || len(reasons) != 0 {
		t.Fatalf("expected eligible, got %v %v", ok, reasons)
	}

	ok2, reasons2 := EvaluateRolloutPolicy(DevicePowerState{HasBatteryInfo: true, BatteryPct: 22, Charging: false, Docked: false, Idle: false, NetworkMetered: true}, pol)
	if ok2 || len(reasons2) != 5 {
		t.Fatalf("expected deferred with 5 reasons, got %v %v", ok2, reasons2)
	}
}

func TestAttestChallengeRoundTrip(t *testing.T) {
	pub, priv, err := GenerateSoftwareIdentityKey()
	if err != nil {
		t.Fatalf("keygen failed: %v", err)
	}
	sigB64, _, _ := SignAttestChallenge(priv, "dev-01", "nonce123", "deadbeef")
	sig, err := base64.StdEncoding.DecodeString(sigB64)
	if err != nil {
		t.Fatalf("decode sig: %v", err)
	}
	if !ed25519.Verify(pub, CanonicalAttestMessage("dev-01", "nonce123", "deadbeef"), sig) {
		t.Fatalf("valid Ed25519 attestation signature failed verify")
	}
	if ed25519.Verify(pub, CanonicalAttestMessage("dev-01", "tampered", "deadbeef"), sig) {
		t.Fatalf("tampered nonce must fail verify")
	}
}
