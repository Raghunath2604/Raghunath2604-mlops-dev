package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// AttestationCapability describes detected hardware-rooted identity modules on Linux/ARM64/x86.
type AttestationCapability struct {
	Provider       string `json:"provider"` // tpm2 | atecc608 | secure_enclave | software_key
	HardwareRooted bool   `json:"hardware_rooted"`
	DevicePath     string `json:"device_path,omitempty"`
}

// ProbeAttestationHardware checks standard Linux TPM 2.0 & ATECC608 device nodes (zero CGO).
func ProbeAttestationHardware() AttestationCapability {
	for _, p := range []string{"/dev/tpmrm0", "/dev/tpm0"} {
		if fi, err := os.Stat(p); err == nil && !fi.IsDir() {
			return AttestationCapability{Provider: "tpm2", HardwareRooted: true, DevicePath: p}
		}
	}
	if matches, _ := filepath.Glob("/sys/bus/i2c/devices/*/name"); len(matches) > 0 {
		for _, m := range matches {
			if b, err := os.ReadFile(m); err == nil {
				nm := strings.ToLower(strings.TrimSpace(string(b)))
				if strings.Contains(nm, "atecc") || strings.Contains(nm, "se050") || strings.Contains(nm, "optiga") {
					return AttestationCapability{Provider: "atecc608", HardwareRooted: true, DevicePath: m}
				}
			}
		}
	}
	return AttestationCapability{Provider: "software_key", HardwareRooted: false}
}

// CanonicalAttestMessage matches sdk/server/api.py /v1/devices/<id>/attest/verify exactly.
func CanonicalAttestMessage(deviceID, nonce, pcrDigest string) []byte {
	return []byte(fmt.Sprintf("mlops-attest-v1:%s:%s:%s", deviceID, nonce, strings.ToLower(strings.TrimSpace(pcrDigest))))
}

// SignAttestChallenge produces a real Ed25519 proof-of-possession signature over a server nonce.
func SignAttestChallenge(priv ed25519.PrivateKey, deviceID, nonce, pcrDigest string) (sigB64, pubB64, pubSHA256 string) {
	msg := CanonicalAttestMessage(deviceID, nonce, pcrDigest)
	sig := ed25519.Sign(priv, msg)
	pub := priv.Public().(ed25519.PublicKey)
	h := sha256.Sum256(pub)
	return base64.StdEncoding.EncodeToString(sig), base64.StdEncoding.EncodeToString(pub), hex.EncodeToString(h[:])
}

// GenerateSoftwareIdentityKey creates a fresh Ed25519 keypair when no TPM/SE is present.
func GenerateSoftwareIdentityKey() (ed25519.PublicKey, ed25519.PrivateKey, error) {
	return ed25519.GenerateKey(rand.Reader)
}
