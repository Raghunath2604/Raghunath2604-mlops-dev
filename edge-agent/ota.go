package main

import (
	"bytes"
	"compress/bzip2"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strconv"
	"strings"
)

const (
	bsdiffMagic      = "BSDIFF40"
	maxPatchOutBytes = 1024 * 1024 * 1024 // 1 GiB defensive cap against malformed patch headers
)

// ArtifactManifest describes a model or LoRA adapter artifact distributed over OTA.
type ArtifactManifest struct {
	ID         string `json:"id,omitempty"`
	ModelName  string `json:"name"`
	Tag        string `json:"tag"`
	Variant    string `json:"variant"`
	Format     string `json:"format"`
	SHA256     string `json:"sha256"`
	SizeBytes  int64  `json:"size_bytes"`
	Signature  string `json:"signature_ed25519"`
	PatchFrom  string `json:"patch_from_tag,omitempty"`
	PatchSize  int64  `json:"patch_size,omitempty"`
	LoraBase   string `json:"lora_base,omitempty"`
}

// CanonicalArtifactMessage builds the deterministic Ed25519 signing payload matching
// the control plane signer so tampering with any field invalidates verification.
func CanonicalArtifactMessage(modelName, tag, variant, sha256Hex string, sizeBytes int64) []byte {
	msg := fmt.Sprintf("mlops-artifact-v1:%s:%s:%s:%s:%d", modelName, tag, variant, strings.ToLower(sha256Hex), sizeBytes)
	return []byte(msg)
}

// ParseEd25519PublicKey decodes a 32-byte Ed25519 public key from hex or base64.
func ParseEd25519PublicKey(encoded string) (ed25519.PublicKey, error) {
	clean := strings.TrimSpace(encoded)
	if clean == "" {
		return nil, errors.New("empty ed25519 public key")
	}
	if b, err := hex.DecodeString(clean); err == nil && len(b) == ed25519.PublicKeySize {
		return ed25519.PublicKey(b), nil
	}
	if b, err := base64.StdEncoding.DecodeString(clean); err == nil && len(b) == ed25519.PublicKeySize {
		return ed25519.PublicKey(b), nil
	}
	if b, err := base64.RawURLEncoding.DecodeString(clean); err == nil && len(b) == ed25519.PublicKeySize {
		return ed25519.PublicKey(b), nil
	}
	return nil, errors.New("invalid ed25519 public key encoding (expected 32 bytes hex or base64)")
}

// VerifyArtifactSignature verifies SHA-256 content integrity and Ed25519 signature authenticity.
// Rejects any unsigned, corrupted, or tampered model binary before slot staging.
func VerifyArtifactSignature(data []byte, manifest ArtifactManifest, pubKeyEncoded string) error {
	sum := sha256.Sum256(data)
	actualHex := hex.EncodeToString(sum[:])

	expectedSHA := strings.TrimSpace(manifest.SHA256)
	if expectedSHA == "" {
		return errors.New("missing required artifact sha256 digest in manifest")
	}
	if !strings.EqualFold(actualHex, expectedSHA) {
		return fmt.Errorf("sha256 mismatch: expected %s, got %s", manifest.SHA256, actualHex)
	}
	if manifest.SizeBytes > 0 && int64(len(data)) != manifest.SizeBytes {
		return fmt.Errorf("size mismatch: expected %d bytes, got %d", manifest.SizeBytes, len(data))
	}

	pubKey, err := ParseEd25519PublicKey(pubKeyEncoded)
	if err != nil {
		return err
	}
	sigStr := strings.TrimSpace(manifest.Signature)
	if sigStr == "" {
		return errors.New("missing ed25519 artifact signature")
	}

	var sig []byte
	if b, err := base64.StdEncoding.DecodeString(sigStr); err == nil && len(b) == ed25519.SignatureSize {
		sig = b
	} else if b, err := hex.DecodeString(sigStr); err == nil && len(b) == ed25519.SignatureSize {
		sig = b
	} else {
		return errors.New("invalid ed25519 signature encoding")
	}

	sizeToSign := manifest.SizeBytes
	if sizeToSign <= 0 {
		sizeToSign = int64(len(data))
	}
	variant := manifest.Variant
	if variant == "" {
		variant = "all"
	}
	msg := CanonicalArtifactMessage(manifest.ModelName, manifest.Tag, variant, actualHex, sizeToSign)
	if !ed25519.Verify(pubKey, msg, sig) {
		return errors.New("ed25519 signature verification failed")
	}
	return nil
}

// offtin decodes a BSDIFF4 signed-magnitude 64-bit little-endian integer.
func bsdiffOfftin(b []byte) (int64, error) {
	if len(b) < 8 {
		return 0, errors.New("short bsdiff integer")
	}
	var y int64
	y = int64(b[7] & 0x7f)
	for i := 6; i >= 0; i-- {
		y = (y << 8) + int64(b[i])
	}
	if (b[7] & 0x80) != 0 {
		y = -y
	}
	return y, nil
}

// ApplyBSDiff4Patch reconstructs the target binary from oldData + a BSDIFF40 patch in pure Go.
func ApplyBSDiff4Patch(oldData, patchData []byte) ([]byte, error) {
	if len(patchData) < 32 {
		return nil, errors.New("corrupted patch: header shorter than 32 bytes")
	}
	if string(patchData[:8]) != bsdiffMagic {
		return nil, fmt.Errorf("invalid patch magic %q: expected %s", string(patchData[:8]), bsdiffMagic)
	}

	ctrlLen, err := bsdiffOfftin(patchData[8:16])
	if err != nil {
		return nil, err
	}
	diffLen, err := bsdiffOfftin(patchData[16:24])
	if err != nil {
		return nil, err
	}
	newSize, err := bsdiffOfftin(patchData[24:32])
	if err != nil {
		return nil, err
	}
	if ctrlLen < 0 || diffLen < 0 || newSize < 0 || newSize > maxPatchOutBytes {
		return nil, fmt.Errorf("invalid bsdiff4 header lengths ctrl=%d diff=%d new=%d", ctrlLen, diffLen, newSize)
	}
	if int64(len(patchData)) < 32+ctrlLen+diffLen {
		return nil, errors.New("truncated bsdiff4 patch body")
	}

	ctrlReader := bzip2.NewReader(bytes.NewReader(patchData[32 : 32+ctrlLen]))
	diffReader := bzip2.NewReader(bytes.NewReader(patchData[32+ctrlLen : 32+ctrlLen+diffLen]))
	extraReader := bzip2.NewReader(bytes.NewReader(patchData[32+ctrlLen+diffLen:]))

	newData := make([]byte, newSize)
	oldSize := int64(len(oldData))
	var oldpos, newpos int64

	ctrlBuf := make([]byte, 24)
	for newpos < newSize {
		if _, err := io.ReadFull(ctrlReader, ctrlBuf); err != nil {
			return nil, fmt.Errorf("bsdiff4 read ctrl tuple: %w", err)
		}
		addLen, _ := bsdiffOfftin(ctrlBuf[0:8])
		extraLen, _ := bsdiffOfftin(ctrlBuf[8:16])
		seekLen, _ := bsdiffOfftin(ctrlBuf[16:24])

		if addLen < 0 || extraLen < 0 || newpos+addLen+extraLen > newSize {
			return nil, errors.New("corrupt bsdiff4 control lengths exceed newSize")
		}

		if addLen > 0 {
			diffChunk := newData[newpos : newpos+addLen]
			if _, err := io.ReadFull(diffReader, diffChunk); err != nil {
				return nil, fmt.Errorf("bsdiff4 read diff block: %w", err)
			}
			for i := int64(0); i < addLen; i++ {
				if oldpos+i >= 0 && oldpos+i < oldSize {
					newData[newpos+i] += oldData[oldpos+i]
				}
			}
			newpos += addLen
			oldpos += addLen
		}

		if extraLen > 0 {
			extraChunk := newData[newpos : newpos+extraLen]
			if _, err := io.ReadFull(extraReader, extraChunk); err != nil {
				return nil, fmt.Errorf("bsdiff4 read extra block: %w", err)
			}
			newpos += extraLen
		}
		oldpos += seekLen
	}
	return newData, nil
}

// IsZstdFrame reports whether data starts with the Zstandard frame magic bytes.
func IsZstdFrame(data []byte) bool {
	return len(data) >= 4 && data[0] == 0x28 && data[1] == 0xB5 && data[2] == 0x2F && data[3] == 0xFD
}

// ApplyDeltaAuto detects BSDIFF40 or Zstd patch format and applies it safely.
func ApplyDeltaAuto(oldPath string, patchData []byte, outPath string) ([]byte, error) {
	if len(patchData) >= 8 && string(patchData[:8]) == bsdiffMagic {
		oldData, err := os.ReadFile(oldPath)
		if err != nil {
			return nil, fmt.Errorf("read base binary %s: %w", oldPath, err)
		}
		return ApplyBSDiff4Patch(oldData, patchData)
	}
	if IsZstdFrame(patchData) {
		tmpPatch, err := os.CreateTemp("", "mlops-zstd-*.patch")
		if err != nil {
			return nil, err
		}
		tmpPatchName := tmpPatch.Name()
		defer os.Remove(tmpPatchName)
		if _, err := tmpPatch.Write(patchData); err != nil {
			tmpPatch.Close()
			return nil, err
		}
		tmpPatch.Close()

		cmd := exec.Command("zstd", "-d", "-f", "--patch-from="+oldPath, tmpPatchName, "-o", outPath)
		if out, err := cmd.CombinedOutput(); err != nil {
			return nil, fmt.Errorf("zstd --patch-from failed (%v): %s", err, strings.TrimSpace(string(out)))
		}
		return os.ReadFile(outPath)
	}
	return nil, errors.New("unsupported patch format: expected BSDIFF40 or Zstd frame")
}

// FormatSizeHuman converts bytes into human-readable edge transfer labels.
func FormatSizeHuman(b int64) string {
	switch {
	case b >= 1024*1024:
		return strconv.FormatFloat(float64(b)/(1024.0*1024.0), 'f', 2, 64) + " MB"
	case b >= 1024:
		return strconv.FormatFloat(float64(b)/1024.0, 'f', 1, 64) + " KB"
	default:
		return strconv.FormatInt(b, 10) + " B"
	}
}
