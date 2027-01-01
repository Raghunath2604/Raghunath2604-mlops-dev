package main

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// AuditReceipt is written atomically back onto a removable USB drive after verifying/applying
// a signed .mlops or .tar air-gap bundle, creating a tamper-evident offline compliance trail.
type AuditReceipt struct {
	SchemaVersion          string `json:"schema_version"`
	DeviceID               string `json:"device_id"`
	AgentVersion           string `json:"agent_version"`
	BundleName             string `json:"bundle_name"`
	BundleSHA256           string `json:"bundle_sha256"`
	ModelName              string `json:"model_name,omitempty"`
	Tag                    string `json:"tag,omitempty"`
	PreviousSlot           string `json:"previous_slot,omitempty"`
	PreviousTag            string `json:"previous_tag,omitempty"`
	ActiveSlot             string `json:"active_slot,omitempty"`
	ActiveTag              string `json:"active_tag,omitempty"`
	HWClass                string `json:"hw_class"`
	Arch                   string `json:"arch"`
	ABIPreflight           string `json:"abi_preflight"` // passed | failed | skipped
	Status                 string `json:"status"`        // applied | rejected | rolled_back
	Reason                 string `json:"reason,omitempty"`
	TimestampUTC           string `json:"timestamp_utc"`
	ReceiptSHA256          string `json:"receipt_sha256"`
	DeviceSignatureEd25519 string `json:"device_signature_ed25519,omitempty"`
}

func computeFileSHA256(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func canonicalReceiptBytes(r AuditReceipt) []byte {
	r.ReceiptSHA256 = ""
	r.DeviceSignatureEd25519 = ""
	b, _ := json.Marshal(r)
	return b
}

func finalizeReceipt(r *AuditReceipt, privKey ed25519.PrivateKey) {
	canon := canonicalReceiptBytes(*r)
	sum := sha256.Sum256(canon)
	r.ReceiptSHA256 = hex.EncodeToString(sum[:])
	if len(privKey) == ed25519.PrivateKeySize {
		sig := ed25519.Sign(privKey, canon)
		r.DeviceSignatureEd25519 = base64.StdEncoding.EncodeToString(sig)
	}
}

func writeReceiptAtomic(receiptsDir string, r AuditReceipt) (string, error) {
	if err := os.MkdirAll(receiptsDir, 0o755); err != nil {
		return "", err
	}
	tsSafe := strings.NewReplacer(":", "", "-", "").Replace(r.TimestampUTC)
	stem := safeName(strings.TrimSuffix(r.BundleName, filepath.Ext(r.BundleName)))
	outPath := filepath.Join(receiptsDir, fmt.Sprintf("%s_%s_%s.receipt.json", stem, safeName(r.DeviceID), tsSafe))
	raw, err := json.MarshalIndent(r, "", "  ")
	if err != nil {
		return "", err
	}
	tmp := outPath + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return "", err
	}
	if _, err := f.Write(raw); err != nil {
		_ = f.Close()
		_ = os.Remove(tmp)
		return "", err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		_ = os.Remove(tmp)
		return "", err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmp)
		return "", err
	}
	if err := os.Rename(tmp, outPath); err != nil {
		_ = os.Remove(tmp)
		return "", err
	}
	return outPath, nil
}

// ParseEd25519PrivateKey accepts a 64-byte Ed25519 private key (or 32-byte seed) in hex or base64.
func ParseEd25519PrivateKey(encoded string) (ed25519.PrivateKey, error) {
	clean := strings.TrimSpace(encoded)
	if clean == "" {
		return nil, errors.New("empty device ed25519 private key")
	}
	decode := func(raw []byte) (ed25519.PrivateKey, bool) {
		if len(raw) == ed25519.PrivateKeySize {
			return ed25519.PrivateKey(raw), true
		}
		if len(raw) == ed25519.SeedSize {
			return ed25519.NewKeyFromSeed(raw), true
		}
		return nil, false
	}
	if b, err := hex.DecodeString(clean); err == nil {
		if pk, ok := decode(b); ok {
			return pk, nil
		}
	}
	if b, err := base64.StdEncoding.DecodeString(clean); err == nil {
		if pk, ok := decode(b); ok {
			return pk, nil
		}
	}
	return nil, errors.New("invalid device ed25519 private key encoding")
}

func loadAppliedUSBSet(stateDir string) map[string]string {
	path := filepath.Join(stateDir, "usb_applied.json")
	out := map[string]string{}
	if b, err := os.ReadFile(path); err == nil {
		_ = json.Unmarshal(b, &out)
	}
	return out
}

func saveAppliedUSBSet(stateDir string, applied map[string]string) error {
	if err := os.MkdirAll(stateDir, 0o755); err != nil {
		return err
	}
	path := filepath.Join(stateDir, "usb_applied.json")
	raw, err := json.MarshalIndent(applied, "", "  ")
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// SyncUSBMount scans mountDir (and mountDir/bundles) for *.mlops / *.tar air-gap bundles,
// applies each new bundle idempotently with Ed25519 + SHA-256 verification and atomic A/B swap,
// and fsync-writes a tamper-evident AuditReceipt back into <mountDir>/receipts/.
func SyncUSBMount(
	mountDir string,
	stateDir string,
	deviceID string,
	pubKey string,
	devicePrivKey ed25519.PrivateKey,
	slots *SlotManager,
	profile SiliconProfile,
	healthHook string,
	hookTimeout time.Duration,
) ([]AuditReceipt, error) {
	info, err := os.Stat(mountDir)
	if err != nil || !info.IsDir() {
		return nil, fmt.Errorf("usb mount directory unreadable: %s", mountDir)
	}

	var candidates []string
	for _, dir := range []string{mountDir, filepath.Join(mountDir, "bundles")} {
		entries, derr := os.ReadDir(dir)
		if derr != nil {
			continue
		}
		for _, e := range entries {
			if e.IsDir() {
				continue
			}
			low := strings.ToLower(e.Name())
			if strings.HasSuffix(low, ".mlops") || strings.HasSuffix(low, ".tar") {
				candidates = append(candidates, filepath.Join(dir, e.Name()))
			}
		}
	}
	sort.Strings(candidates)
	if len(candidates) == 0 {
		return nil, nil
	}

	applied := loadAppliedUSBSet(stateDir)
	receiptsDir := filepath.Join(mountDir, "receipts")
	var receipts []AuditReceipt

	for _, bundlePath := range candidates {
		bundleName := filepath.Base(bundlePath)
		bundleSHA, herr := computeFileSHA256(bundlePath)
		if herr != nil {
			return receipts, fmt.Errorf("hash bundle %s: %w", bundleName, herr)
		}
		if _, already := applied[bundleSHA]; already {
			continue
		}

		// Snapshot active slot state across all models if manifest readable via ApplyAirgapBundle result.
		rcpt := AuditReceipt{
			SchemaVersion: "1",
			DeviceID:      deviceID,
			AgentVersion:  AgentVersion,
			BundleName:    bundleName,
			BundleSHA256:  bundleSHA,
			HWClass:       profile.HWClass,
			Arch:          profile.Arch,
			ABIPreflight:  "passed",
			TimestampUTC:  time.Now().UTC().Format(time.RFC3339),
		}

		sm, aerr := ApplyAirgapBundle(bundlePath, slots, pubKey, healthHook, hookTimeout)
		if aerr != nil {
			rcpt.Status = "rejected"
			rcpt.ABIPreflight = "failed"
			if strings.Contains(strings.ToLower(aerr.Error()), "rolled back") {
				rcpt.Status = "rolled_back"
				rcpt.ABIPreflight = "passed"
			}
			rcpt.Reason = aerr.Error()
		} else {
			rcpt.Status = "applied"
			rcpt.ModelName = sm.ModelName
			rcpt.Tag = sm.ActiveTag
			rcpt.PreviousSlot = sm.LastGoodSlot
			rcpt.PreviousTag = sm.LastGoodTag
			rcpt.ActiveSlot = sm.ActiveSlot
			rcpt.ActiveTag = sm.ActiveTag
			applied[bundleSHA] = rcpt.TimestampUTC
		}
		finalizeReceipt(&rcpt, devicePrivKey)
		if _, werr := writeReceiptAtomic(receiptsDir, rcpt); werr != nil {
			return receipts, fmt.Errorf("write usb audit receipt: %w", werr)
		}
		receipts = append(receipts, rcpt)
	}
	if err := saveAppliedUSBSet(stateDir, applied); err != nil {
		return receipts, err
	}
	return receipts, nil
}
