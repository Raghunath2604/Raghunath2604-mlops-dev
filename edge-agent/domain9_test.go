package main

import (
	"crypto/tls"
	"testing"
)

func TestControlPlaneTLSConfigDefaultsToTLS13(t *testing.T) {
	cfg := AgentConfig{}
	tlsCfg := controlPlaneTLSConfig(cfg, "")
	if tlsCfg.MinVersion != tls.VersionTLS13 {
		t.Fatalf("expected default MinVersion TLS 1.3 (%x), got %x", tls.VersionTLS13, tlsCfg.MinVersion)
	}
	legacyCfg := controlPlaneTLSConfig(cfg, "1.2")
	if legacyCfg.MinVersion != tls.VersionTLS12 {
		t.Fatalf("expected explicit 1.2 opt-in MinVersion TLS 1.2 (%x), got %x", tls.VersionTLS12, legacyCfg.MinVersion)
	}
}
