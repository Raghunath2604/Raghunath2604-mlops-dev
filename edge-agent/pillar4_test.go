package main

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseMountFSTypeAndTmpfsDetection(t *testing.T) {
	sample := strings.Join([]string{
		"/dev/mmcblk0p2 / ext4 rw,relatime 0 1",
		"tmpfs /dev/shm tmpfs rw,nosuid,nodev 0 0",
		"ramfs /run/ram ramfs rw 0 0",
		"/dev/nvme0n1p1 /var/lib/mlops ext4 rw 0 0",
	}, "\n")
	if fs := ParseMountFSType(sample, "/dev/shm/mlops-vault"); fs != "tmpfs" {
		t.Fatalf("expected tmpfs for /dev/shm/mlops-vault, got %q", fs)
	}
	if fs := ParseMountFSType(sample, "/run/ram/keys"); fs != "ramfs" {
		t.Fatalf("expected ramfs for /run/ram/keys, got %q", fs)
	}
	if fs := ParseMountFSType(sample, "/var/lib/mlops/models"); fs != "ext4" {
		t.Fatalf("expected ext4 for /var/lib/mlops/models, got %q", fs)
	}
}

func TestRAMModelVaultEncryptDecryptAndZeroize(t *testing.T) {
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	plain := []byte("PROPRIETARY_TENSORRT_ENGINE_WEIGHTS_DEFENSE_GRADE")
	env, err := EncryptModelAtRest(plain, key, []byte("detector:v3.0"))
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(env, plain) {
		t.Fatalf("encrypted envelope leaked plaintext weights")
	}

	vaultDir := filepath.Join(t.TempDir(), "vault")
	// RequireTmpfs=true must fail closed on non-tmpfs host paths (e.g. ext4/NTFS/CI runner disk).
	if isTmpfs, _ := IsTmpfsBacked(vaultDir); !isTmpfs {
		if _, err := OpenRAMModelVault(vaultDir, true); err == nil {
			t.Fatalf("expected requireTmpfs=true to fail closed on non-tmpfs directory")
		}
	}

	v, err := OpenRAMModelVault(vaultDir, false)
	if err != nil {
		t.Fatal(err)
	}
	// Wrong tag AAD must fail authentication and stage nothing.
	if _, err := v.StageEncrypted("detector", "v9.9", env, key); err == nil {
		t.Fatalf("expected AAD mismatch rejection")
	}

	ramPath, err := v.StageEncrypted("detector", "v3.0", env, key)
	if err != nil {
		t.Fatalf("StageEncrypted failed: %v", err)
	}
	got, err := os.ReadFile(ramPath)
	if err != nil || !bytes.Equal(got, plain) {
		t.Fatalf("staged RAM plaintext mismatch: err=%v", err)
	}

	// Scrubbing and closing removes plaintext completely.
	v.Close()
	if _, err := os.Stat(ramPath); !os.IsNotExist(err) {
		t.Fatalf("expected staged file scrubbed and removed after Close()")
	}
}

func TestTPM2UnavailableFailsClosed(t *testing.T) {
	att := ProbeAttestationHardware()
	if !att.HardwareRooted || att.Provider != "tpm2" {
		if _, _, err := ReadTPM2PCRDigest("sha256:0,7"); err == nil {
			t.Fatalf("expected honest error when TPM 2.0 is absent")
		}
		if _, err := UnsealKeyWithTPM2("/nonexistent.ctx"); err == nil {
			t.Fatalf("expected honest error when TPM 2.0 unseal is unavailable")
		}
	}
}

func TestCompliancePostureHashIntegrity(t *testing.T) {
	cfg := AgentConfig{DeviceID: "def-01", PubKey: "abcdef"}
	prof := SiliconProfile{HWClass: "jetson_orin", Arch: "arm64"}
	p := BuildCompliancePosture(cfg, prof)
	if !p.Ed25519Pinned || p.RescueShellEnabled || len(p.ReportSHA256) != 64 {
		t.Fatalf("unexpected compliance posture: %+v", p)
	}
	check := p
	check.ReportSHA256 = ""
	raw, _ := json.Marshal(check)
	sum := sha256.Sum256(raw)
	if hex.EncodeToString(sum[:]) != p.ReportSHA256 {
		t.Fatalf("compliance posture SHA-256 mismatch")
	}
}
