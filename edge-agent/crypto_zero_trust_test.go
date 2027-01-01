package main

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"strings"
	"testing"
)

func TestModelEncryptionAtRestRoundTripAndTamper(t *testing.T) {
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatalf("rand key: %v", err)
	}
	parsed, err := ParseSymmetricKey(hex.EncodeToString(key))
	if err != nil || !bytes.Equal(parsed, key) {
		t.Fatalf("ParseSymmetricKey failed: %v", err)
	}

	plain := []byte("PROPRIETARY_MODEL_WEIGHTS_FLOAT16")
	aad := []byte("defect-net:v2.0")
	enc, err := EncryptModelAtRest(plain, key, aad)
	if err != nil {
		t.Fatalf("EncryptModelAtRest: %v", err)
	}
	if !IsEncryptedModel(enc) {
		t.Fatal("expected IsEncryptedModel == true")
	}

	got, err := DecryptModelAtRest(enc, key, aad)
	if err != nil || !bytes.Equal(got, plain) {
		t.Fatalf("DecryptModelAtRest mismatch: err=%v", err)
	}
	// Wrong AAD must fail authentication.
	if _, err := DecryptModelAtRest(enc, key, []byte("other-model:v1.0")); err == nil {
		t.Fatal("expected AAD mismatch to fail decryption")
	}
	// Single-bit tamper must fail authentication.
	tampered := append([]byte(nil), enc...)
	tampered[len(tampered)-1] ^= 0x01
	if _, err := DecryptModelAtRest(tampered, key, aad); err == nil {
		t.Fatal("expected tampered ciphertext to fail GCM authentication")
	}
	// Wrong key must fail authentication.
	wrongKey := make([]byte, 32)
	wrongKey[0] = 0xAA
	if _, err := DecryptModelAtRest(enc, wrongKey, aad); err == nil {
		t.Fatal("expected wrong key to fail decryption")
	}
}

func makeSignedManifestWithKey(t *testing.T, priv ed25519.PrivateKey, model, tag string, data []byte) ArtifactManifest {
	t.Helper()
	sum := sha256.Sum256(data)
	shaHex := hex.EncodeToString(sum[:])
	msg := CanonicalArtifactMessage(model, tag, "all", shaHex, int64(len(data)))
	sig := ed25519.Sign(priv, msg)
	return ArtifactManifest{
		ModelName: model,
		Tag:       tag,
		Variant:   "all",
		Format:    "onnx",
		SHA256:    shaHex,
		SizeBytes: int64(len(data)),
		Signature: base64.StdEncoding.EncodeToString(sig),
	}
}

func TestTrustedKeyringRotationAndRevocation(t *testing.T) {
	pub1, priv1, _ := ed25519.GenerateKey(rand.Reader)
	pub2, priv2, _ := ed25519.GenerateKey(rand.Reader)
	kid1 := ComputeKeyID(pub1)
	kid2 := ComputeKeyID(pub2)

	kr := TrustedKeyring{
		ActiveKeys: map[string]string{
			kid1: hex.EncodeToString(pub1),
			kid2: hex.EncodeToString(pub2),
		},
		RevokedKIDs: []string{kid1},
	}

	payload := []byte("SIGNED_WEIGHTS_V3")
	mRevoked := makeSignedManifestWithKey(t, priv1, "cam", "v3", payload)
	if _, err := kr.VerifyWithKeyring(payload, mRevoked, kid1); err == nil || !strings.Contains(err.Error(), "revoked") {
		t.Fatalf("expected revoked key rejection, got err=%v", err)
	}
	if _, err := kr.VerifyWithKeyring(payload, mRevoked, ""); err == nil {
		t.Fatal("expected legacy empty-kid check to refuse revoked key signature")
	}

	mValid := makeSignedManifestWithKey(t, priv2, "cam", "v3", payload)
	matched, err := kr.VerifyWithKeyring(payload, mValid, kid2)
	if err != nil || matched != kid2 {
		t.Fatalf("expected kid2 verification ok, matched=%q err=%v", matched, err)
	}
	matchedLegacy, err := kr.VerifyWithKeyring(payload, mValid, "")
	if err != nil || matchedLegacy != kid2 {
		t.Fatalf("expected legacy keyring match kid2, matched=%q err=%v", matchedLegacy, err)
	}
}

func TestVersionCounterAntiRollbackPersistence(t *testing.T) {
	dir := t.TempDir()
	vcs, err := OpenVersionCounterStore(dir)
	if err != nil {
		t.Fatalf("OpenVersionCounterStore: %v", err)
	}
	if err := vcs.CheckAndAdvance("vision", 10, false); err != nil {
		t.Fatalf("advance to 10: %v", err)
	}
	if err := vcs.CheckAndAdvance("vision", 12, false); err != nil {
		t.Fatalf("advance to 12: %v", err)
	}
	// Reload from disk to verify fsynced persistence.
	reloaded, err := OpenVersionCounterStore(dir)
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	if reloaded.Current("vision") != 12 {
		t.Fatalf("expected persisted high-water mark 12, got %d", reloaded.Current("vision"))
	}
	// Replay of older signed version must fail unless emergency override is explicitly set.
	if err := reloaded.CheckAndAdvance("vision", 11, false); err == nil || !strings.Contains(err.Error(), "anti_rollback_violation") {
		t.Fatalf("expected anti_rollback_violation, got %v", err)
	}
	if err := reloaded.CheckAndAdvance("vision", 11, true); err != nil {
		t.Fatalf("expected explicit emergency rollback override to succeed: %v", err)
	}
}
