package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

const (
	modelEncMagic = "MLOPSENC1"
	modelEncKeySz = 32 // AES-256
	modelGCMNonce = 12
)

// ParseSymmetricKey decodes a 32-byte AES-256 key from hex or base64 (never hardcoded).
func ParseSymmetricKey(encoded string) ([]byte, error) {
	clean := strings.TrimSpace(encoded)
	if clean == "" {
		return nil, errors.New("empty model encryption key")
	}
	if b, err := hex.DecodeString(clean); err == nil && len(b) == modelEncKeySz {
		return b, nil
	}
	if b, err := base64.StdEncoding.DecodeString(clean); err == nil && len(b) == modelEncKeySz {
		return b, nil
	}
	if b, err := base64.RawURLEncoding.DecodeString(clean); err == nil && len(b) == modelEncKeySz {
		return b, nil
	}
	return nil, errors.New("invalid AES-256 key encoding (expected 32 bytes hex or base64)")
}

// IsEncryptedModel checks for the MLOPSENC1 authenticated encryption envelope magic.
func IsEncryptedModel(data []byte) bool {
	return len(data) >= len(modelEncMagic)+modelGCMNonce+16 && string(data[:len(modelEncMagic)]) == modelEncMagic
}

// EncryptModelAtRest seals raw model weights using AES-256-GCM bound to optional AAD (e.g. modelName:tag).
// Wire format: MLOPSENC1 (9B) || nonce (12B) || ciphertext+tag.
func EncryptModelAtRest(plaintext, key, aad []byte) ([]byte, error) {
	if len(key) != modelEncKeySz {
		return nil, fmt.Errorf("invalid AES-256 key size %d (want %d)", len(key), modelEncKeySz)
	}
	blk, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(blk)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, modelGCMNonce)
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	out := make([]byte, 0, len(modelEncMagic)+modelGCMNonce+len(plaintext)+gcm.Overhead())
	out = append(out, []byte(modelEncMagic)...)
	out = append(out, nonce...)
	out = gcm.Seal(out, nonce, plaintext, aad)
	return out, nil
}

// DecryptModelAtRest authenticates and decrypts an MLOPSENC1 envelope before inference loading.
// Any bit flip, wrong key, or mismatched AAD fails GCM authentication cleanly.
func DecryptModelAtRest(envelope, key, aad []byte) ([]byte, error) {
	if len(key) != modelEncKeySz {
		return nil, fmt.Errorf("invalid AES-256 key size %d (want %d)", len(key), modelEncKeySz)
	}
	if !IsEncryptedModel(envelope) {
		return nil, errors.New("not a valid MLOPSENC1 encrypted model envelope")
	}
	blk, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(blk)
	if err != nil {
		return nil, err
	}
	nonceStart := len(modelEncMagic)
	ctStart := nonceStart + modelGCMNonce
	nonce := envelope[nonceStart:ctStart]
	ct := envelope[ctStart:]
	plain, err := gcm.Open(nil, nonce, ct, aad)
	if err != nil {
		return nil, fmt.Errorf("model decryption/authentication failed: %w", err)
	}
	return plain, nil
}

// TrustedKeyring holds active Ed25519 signing keys plus an explicit revocation list for emergency rotation.
type TrustedKeyring struct {
	ActiveKeys  map[string]string `json:"active_keys"`  // kid -> hex/base64 Ed25519 pubkey
	RevokedKIDs []string          `json:"revoked_kids"` // revoked key IDs permanently rejected
}

// IsKeyRevoked reports whether kid appears on the emergency revocation list.
func (kr TrustedKeyring) IsKeyRevoked(kid string) bool {
	if kid == "" {
		return false
	}
	for _, r := range kr.RevokedKIDs {
		if strings.EqualFold(strings.TrimSpace(r), strings.TrimSpace(kid)) {
			return true
		}
	}
	return false
}

// VerifyWithKeyring validates SHA-256 + Ed25519 signature against active non-revoked keys.
// When kid is non-empty, revocation is checked first and only that key is accepted.
// When kid is empty, every non-revoked active key is tried cleanly for legacy compatibility.
func (kr TrustedKeyring) VerifyWithKeyring(data []byte, manifest ArtifactManifest, kid string) (matchedKID string, err error) {
	if len(kr.ActiveKeys) == 0 {
		return "", errors.New("trusted keyring contains no active Ed25519 keys")
	}
	kid = strings.TrimSpace(kid)
	if kid != "" {
		if kr.IsKeyRevoked(kid) {
			return "", fmt.Errorf("signing key %q is revoked", kid)
		}
		pub, ok := kr.ActiveKeys[kid]
		if !ok {
			return "", fmt.Errorf("unknown signing key %q", kid)
		}
		if err := VerifyArtifactSignature(data, manifest, pub); err != nil {
			return "", err
		}
		return kid, nil
	}

	var lastErr error
	for id, pub := range kr.ActiveKeys {
		if kr.IsKeyRevoked(id) {
			continue
		}
		if _, parseErr := ParseEd25519PublicKey(pub); parseErr != nil {
			lastErr = parseErr
			continue
		}
		if verr := VerifyArtifactSignature(data, manifest, pub); verr == nil {
			return id, nil
		} else {
			lastErr = verr
		}
	}
	if lastErr == nil {
		lastErr = errors.New("all keyring signing keys are revoked")
	}
	return "", lastErr
}

// ComputeKeyID derives a deterministic short fingerprint from an Ed25519 public key.
func ComputeKeyID(pub ed25519.PublicKey) string {
	sum := sha256.Sum256(pub)
	return "ed25519-" + hex.EncodeToString(sum[:6])
}

// VersionCounterStore persists strictly monotonic per-model artifact version numbers under stateDir
// to block replay/downgrade attacks carrying older signed binaries.
type VersionCounterStore struct {
	mu   sync.Mutex
	path string
	data map[string]uint64
}

// OpenVersionCounterStore loads (or creates) <stateDir>/anti_rollback_counters.json.
func OpenVersionCounterStore(stateDir string) (*VersionCounterStore, error) {
	if err := os.MkdirAll(stateDir, 0o755); err != nil {
		return nil, err
	}
	vcs := &VersionCounterStore{
		path: filepath.Join(stateDir, "anti_rollback_counters.json"),
		data: map[string]uint64{},
	}
	if raw, err := os.ReadFile(vcs.path); err == nil && len(bytes.TrimSpace(raw)) > 0 {
		if jerr := json.Unmarshal(raw, &vcs.data); jerr != nil {
			return nil, fmt.Errorf("corrupt anti-rollback counter store: %w", jerr)
		}
	}
	return vcs, nil
}

// CheckAndAdvance rejects any version < current high-water mark unless allowEmergencyRollback is true.
// When incoming > current, it atomically persists and fsyncs the new high-water mark.
func (vcs *VersionCounterStore) CheckAndAdvance(modelName string, incoming uint64, allowEmergencyRollback bool) error {
	if strings.TrimSpace(modelName) == "" {
		return errors.New("empty model name for version counter")
	}
	vcs.mu.Lock()
	defer vcs.mu.Unlock()
	cur := vcs.data[modelName]
	if incoming < cur && !allowEmergencyRollback {
		return fmt.Errorf("anti_rollback_violation for %s: incoming version %d < high-water mark %d", modelName, incoming, cur)
	}
	if incoming > cur {
		vcs.data[modelName] = incoming
		if err := vcs.persistLocked(); err != nil {
			vcs.data[modelName] = cur
			return err
		}
	}
	return nil
}

func (vcs *VersionCounterStore) Current(modelName string) uint64 {
	vcs.mu.Lock()
	defer vcs.mu.Unlock()
	return vcs.data[modelName]
}

func (vcs *VersionCounterStore) persistLocked() error {
	raw, err := json.MarshalIndent(vcs.data, "", "  ")
	if err != nil {
		return err
	}
	tmp := vcs.path + ".tmp"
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
	return os.Rename(tmp, vcs.path)
}
