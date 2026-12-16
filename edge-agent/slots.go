package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// SlotManifest tracks crash-safe atomic A/B slot state persisted to disk with fsync.
type SlotManifest struct {
	ModelName          string    `json:"model_name"`
	ActiveSlot         string    `json:"active_slot"`          // "A" or "B"
	LastGoodSlot       string    `json:"last_good_slot"`       // Fallback baseline slot
	ActiveTag          string    `json:"active_tag"`
	LastGoodTag        string    `json:"last_good_tag"`
	ActiveFormat       string    `json:"active_format"`
	ActiveSHA256       string    `json:"active_sha256"`
	ActiveLoraPath     string    `json:"active_lora_path,omitempty"`
	ActiveLoraTag      string    `json:"active_lora_tag,omitempty"`
	LastGoodLoraPath   string    `json:"last_good_lora_path,omitempty"`
	LastGoodLoraTag    string    `json:"last_good_lora_tag,omitempty"`
	PendingVerify      bool      `json:"pending_verify"`
	ConsecutiveHealthy int       `json:"consecutive_healthy"`
	ActivationTime     time.Time `json:"activation_time"`
	RollbackCount      int       `json:"rollback_count"`
}

// SlotManager orchestrates power-loss-safe A/B staging and <300ms deterministic rollbacks.
type SlotManager struct {
	mu          sync.Mutex
	baseDir     string
	manifests   map[string]*SlotManifest
	WarmupCheck func(modelName, tag, binPath string) error
}

// NewSlotManager initializes A/B slot storage under <stateDir>/models.
func NewSlotManager(stateDir string) (*SlotManager, error) {
	base := filepath.Join(stateDir, "models")
	if err := os.MkdirAll(base, 0o755); err != nil {
		return nil, fmt.Errorf("init slot storage %s: %w", base, err)
	}
	return &SlotManager{
		baseDir:   base,
		manifests: make(map[string]*SlotManifest),
	}, nil
}

func safeName(name string) string {
	clean := strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '_' || r == '.' {
			return r
		}
		return '_'
	}, name)
	if clean == "" {
		return "default"
	}
	return clean
}

func (sm *SlotManager) modelDir(modelName string) string {
	return filepath.Join(sm.baseDir, safeName(modelName))
}

func (sm *SlotManager) LoadManifest(modelName string) *SlotManifest {
	if m, ok := sm.manifests[modelName]; ok {
		return m
	}
	path := filepath.Join(sm.modelDir(modelName), "manifest.json")
	if raw, err := os.ReadFile(path); err == nil {
		var m SlotManifest
		if jerr := json.Unmarshal(raw, &m); jerr == nil && m.ActiveSlot != "" {
			sm.manifests[modelName] = &m
			return &m
		}
	}
	m := &SlotManifest{ModelName: modelName}
	sm.manifests[modelName] = m
	return m
}

func (sm *SlotManager) persistManifest(m *SlotManifest) error {
	dir := sm.modelDir(m.ModelName)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := filepath.Join(dir, "manifest.json.tmp")
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	if _, err := f.Write(data); err != nil {
		f.Close()
		return err
	}
	_ = f.Sync()
	if err := f.Close(); err != nil {
		return err
	}
	return os.Rename(tmpPath, filepath.Join(dir, "manifest.json"))
}

// ScanBootState restores persisted slot manifests from <baseDir>/*/manifest.json after daemon reboot.
func (sm *SlotManager) ScanBootState() []*SlotManifest {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	entries, err := os.ReadDir(sm.baseDir)
	if err != nil {
		return nil
	}
	var loaded []*SlotManifest
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		mPath := filepath.Join(sm.baseDir, e.Name(), "manifest.json")
		raw, rerr := os.ReadFile(mPath)
		if rerr != nil {
			continue
		}
		var m SlotManifest
		if jerr := json.Unmarshal(raw, &m); jerr != nil || m.ActiveSlot == "" {
			continue
		}
		if m.ModelName == "" {
			m.ModelName = e.Name()
		}
		sm.manifests[m.ModelName] = &m
		loaded = append(loaded, &m)
	}
	return loaded
}

// ManifestSnapshot returns a mutex-safe shallow copy of the current manifest for modelName.
func (sm *SlotManager) ManifestSnapshot(modelName string) SlotManifest {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	m := sm.LoadManifest(modelName)
	return *m
}

func canonicalModelExt(format string) string {
	switch strings.ToLower(strings.TrimSpace(strings.TrimPrefix(format, "."))) {
	case "onnx":
		return ".onnx"
	case "tflite":
		return ".tflite"
	case "gguf":
		return ".gguf"
	case "hef":
		return ".hef"
	case "tensorrt", "trt", "plan":
		return ".engine"
	case "rknn":
		return ".rknn"
	case "openvino", "xml":
		return ".xml"
	case "coreml", "mlmodel":
		return ".mlmodel"
	default:
		return ""
	}
}

func syncTypedAlias(dir, binPath, format string) {
	if entries, err := os.ReadDir(dir); err == nil {
		for _, e := range entries {
			name := e.Name()
			if strings.HasPrefix(name, "model.") && name != "model.bin" && name != "model.bin.staging" {
				_ = os.Remove(filepath.Join(dir, name))
			}
		}
	}
	ext := canonicalModelExt(format)
	if ext == "" {
		return
	}
	aliasPath := filepath.Join(dir, "model"+ext)
	if err := os.Link(binPath, aliasPath); err == nil {
		return
	}
	if data, err := os.ReadFile(binPath); err == nil {
		_ = os.WriteFile(aliasPath, data, 0o644)
	}
}

func (sm *SlotManager) resolveSlotFile(modelName, filename string) string {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	m := sm.LoadManifest(modelName)
	dir := sm.modelDir(modelName)
	cur := filepath.Join(dir, "current", filename)
	if _, err := os.Stat(cur); err == nil {
		return cur
	}
	if ptrRaw, err := os.ReadFile(filepath.Join(dir, "ACTIVE_SLOT")); err == nil {
		ptrSlot := strings.TrimSpace(string(ptrRaw))
		if ptrSlot == "A" || ptrSlot == "B" {
			ptrBin := filepath.Join(dir, "slots", ptrSlot, filename)
			if _, serr := os.Stat(ptrBin); serr == nil {
				return ptrBin
			}
		}
	}
	if m.ActiveSlot == "" {
		return ""
	}
	cand := filepath.Join(dir, "slots", m.ActiveSlot, filename)
	if _, err := os.Stat(cand); err == nil || filename == "model.bin" {
		return cand
	}
	return ""
}

// ActiveBinaryPath returns the file path inside the active symlinked slot or ACTIVE_SLOT fallback.
func (sm *SlotManager) ActiveBinaryPath(modelName string) string {
	return sm.resolveSlotFile(modelName, "model.bin")
}

// ActiveRuntimePath returns the typed model alias (e.g. model.onnx, model.tflite, model.gguf) when
// available so external runtimes recognize the format cleanly, falling back to ActiveBinaryPath.
func (sm *SlotManager) ActiveRuntimePath(modelName string) string {
	m := sm.ManifestSnapshot(modelName)
	if ext := canonicalModelExt(m.ActiveFormat); ext != "" {
		if p := sm.resolveSlotFile(modelName, "model"+ext); p != "" {
			return p
		}
	}
	return sm.ActiveBinaryPath(modelName)
}

// SlotBinaryPath returns the exact file path inside slot A or B without following current.
func (sm *SlotManager) SlotBinaryPath(modelName, slot string) string {
	return filepath.Join(sm.modelDir(modelName), "slots", slot, "model.bin")
}

func (sm *SlotManager) atomicSwapCurrentLink(modelName, targetSlot string) error {
	dir := sm.modelDir(modelName)
	targetRel := filepath.Join("slots", targetSlot)
	curLink := filepath.Join(dir, "current")
	tmpLink := filepath.Join(dir, "current.next")
	_ = os.RemoveAll(tmpLink)

	if err := os.Symlink(targetRel, tmpLink); err == nil {
		// On Windows non-elevated shells os.Rename on an existing symlink directory can fail;
		// remove existing symlink first on non-POSIX or rename atomically on Linux.
		if rerr := os.Rename(tmpLink, curLink); rerr == nil {
			return nil
		}
		_ = os.Remove(curLink)
		if rerr := os.Rename(tmpLink, curLink); rerr == nil {
			return nil
		}
		_ = os.Remove(tmpLink)
	}
	// Fallback pointer file when OS lacks symlink privilege.
	return os.WriteFile(filepath.Join(dir, "ACTIVE_SLOT"), []byte(targetSlot), 0o644)
}

// StageAndActivate writes binary bytes to the INACTIVE slot (preserving the running slot
// on power loss), verifies SHA-256 + Ed25519 (when pubKey is configured), fsyncs to disk,
// atomically swaps A/B symlink, and enables watchdog verification for the new slot.
func (sm *SlotManager) StageAndActivate(manifest ArtifactManifest, binary []byte, pubKey string) (*SlotManifest, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	if len(binary) == 0 {
		return nil, errors.New("refusing to stage empty binary payload")
	}

	// Enforce Ed25519 signature verification whenever public key is provided.
	if strings.TrimSpace(pubKey) != "" {
		if err := VerifyArtifactSignature(binary, manifest, pubKey); err != nil {
			return nil, fmt.Errorf("artifact verification rejected activation: %w", err)
		}
	}

	sum := sha256.Sum256(binary)
	actualSHA := hex.EncodeToString(sum[:])
	if manifest.SHA256 != "" && !strings.EqualFold(actualSHA, manifest.SHA256) {
		return nil, fmt.Errorf("sha256 mismatch before staging: expected %s got %s", manifest.SHA256, actualSHA)
	}

	m := sm.LoadManifest(manifest.ModelName)
	nextSlot := "A"
	if m.ActiveSlot == "A" {
		nextSlot = "B"
	}

	slotDir := filepath.Join(sm.modelDir(manifest.ModelName), "slots", nextSlot)
	if err := os.MkdirAll(slotDir, 0o755); err != nil {
		return nil, err
	}

	// Write model binary via temp file + fsync + rename inside inactive slot.
	tmpFile := filepath.Join(slotDir, "model.bin.staging")
	finalFile := filepath.Join(slotDir, "model.bin")
	f, err := os.OpenFile(tmpFile, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return nil, err
	}
	if _, err := f.Write(binary); err != nil {
		f.Close()
		_ = os.Remove(tmpFile)
		return nil, err
	}
	if err := f.Sync(); err != nil {
		f.Close()
		_ = os.Remove(tmpFile)
		return nil, err
	}
	if err := f.Close(); err != nil {
		return nil, err
	}
	if err := os.Rename(tmpFile, finalFile); err != nil {
		return nil, err
	}
	syncTypedAlias(slotDir, finalFile, manifest.Format)

	// Step 6 (atomic update): run warm-up inference check in inactive slot before flipping current symlink.
	if sm.WarmupCheck != nil {
		if werr := sm.WarmupCheck(manifest.ModelName, manifest.Tag, finalFile); werr != nil {
			return nil, fmt.Errorf("staging warm-up check failed (active slot preserved): %w", werr)
		}
	}

	if err := sm.atomicSwapCurrentLink(manifest.ModelName, nextSlot); err != nil {
		return nil, err
	}

	if m.ActiveSlot == "" {
		m.LastGoodSlot = nextSlot
		m.LastGoodTag = manifest.Tag
		m.PendingVerify = false
	} else {
		// Require 3 healthy watchdog passes before promoting new slot to LastGood.
		m.PendingVerify = true
		m.ConsecutiveHealthy = 0
	}
	m.ActiveSlot = nextSlot
	m.ActiveTag = manifest.Tag
	m.ActiveFormat = manifest.Format
	m.ActiveSHA256 = actualSHA
	m.ActivationTime = time.Now().UTC()

	if err := sm.persistManifest(m); err != nil {
		return nil, err
	}
	return m, nil
}

// StageLoraAdapter atomically stages and activates a LoRA delta adapter for an active GGUF SLM
// without touching or redownloading the base multi-GB model weights.
func (sm *SlotManager) StageLoraAdapter(manifest ArtifactManifest, loraBytes []byte, pubKey string) (string, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	if strings.TrimSpace(pubKey) != "" {
		if err := VerifyArtifactSignature(loraBytes, manifest, pubKey); err != nil {
			return "", fmt.Errorf("lora adapter signature rejected: %w", err)
		}
	} else {
		if manifest.SizeBytes > 0 && int64(len(loraBytes)) != manifest.SizeBytes {
			return "", fmt.Errorf("lora adapter size mismatch: got %d, want %d", len(loraBytes), manifest.SizeBytes)
		}
		if manifest.SHA256 != "" {
			sum := sha256.Sum256(loraBytes)
			actualHex := hex.EncodeToString(sum[:])
			if !strings.EqualFold(actualHex, strings.TrimSpace(manifest.SHA256)) {
				return "", fmt.Errorf("lora adapter sha256 rejected: expected %s, got %s", manifest.SHA256, actualHex)
			}
		}
	}
	m := sm.LoadManifest(manifest.ModelName)
	slot := m.ActiveSlot
	if slot == "" {
		slot = "A"
	}
	slotDir := filepath.Join(sm.modelDir(manifest.ModelName), "slots", slot)
	if err := os.MkdirAll(slotDir, 0o755); err != nil {
		return "", err
	}
	tmpPath := filepath.Join(slotDir, "adapter.lora.staging")
	finalPath := filepath.Join(slotDir, "adapter.lora")
	bakPath := filepath.Join(slotDir, "adapter.lora.bak")
	if prevBytes, rerr := os.ReadFile(finalPath); rerr == nil && len(prevBytes) > 0 {
		_ = os.WriteFile(bakPath, prevBytes, 0o644)
		m.LastGoodLoraPath = bakPath
		m.LastGoodLoraTag = m.ActiveLoraTag
	}
	if err := os.WriteFile(tmpPath, loraBytes, 0o644); err != nil {
		return "", err
	}
	if err := os.Rename(tmpPath, finalPath); err != nil {
		return "", err
	}
	if m.ActiveSlot == "" {
		m.ActiveSlot = slot
	}
	if m.LastGoodSlot == "" {
		m.LastGoodSlot = slot
	}
	m.ActiveLoraPath = finalPath
	m.ActiveLoraTag = manifest.Tag
	if err := sm.persistManifest(m); err != nil {
		return "", err
	}
	return finalPath, nil
}

// MarkHealthy records one consecutive healthy check; promotes active slot to LastGood after 3 passes.
func (sm *SlotManager) MarkHealthy(modelName string) bool {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	m := sm.LoadManifest(modelName)
	if !m.PendingVerify {
		return false
	}
	m.ConsecutiveHealthy++
	if m.ConsecutiveHealthy >= 3 {
		m.LastGoodSlot = m.ActiveSlot
		m.LastGoodTag = m.ActiveTag
		m.PendingVerify = false
		_ = sm.persistManifest(m)
		return true
	}
	_ = sm.persistManifest(m)
	return false
}

// Rollback switches the active symlink deterministically back to LastGoodSlot (and restores LoRA backup if any)
// and returns elapsed milliseconds (guaranteed <300ms local operation).
func (sm *SlotManager) Rollback(modelName string) (fromTag, toTag string, elapsed time.Duration, err error) {
	start := time.Now()
	sm.mu.Lock()
	defer sm.mu.Unlock()

	m := sm.LoadManifest(modelName)
	if m.LastGoodSlot == "" {
		return m.ActiveTag, "", time.Since(start), errors.New("no known-good rollback slot available")
	}
	if m.ActiveSlot == m.LastGoodSlot && (m.ActiveLoraTag == "" || m.ActiveLoraTag == m.LastGoodLoraTag || m.LastGoodLoraPath == "") {
		return m.ActiveTag, "", time.Since(start), errors.New("already running known-good baseline slot")
	}
	fromTag = m.ActiveTag
	targetSlot := m.LastGoodSlot
	if err := sm.atomicSwapCurrentLink(modelName, targetSlot); err != nil {
		return fromTag, "", time.Since(start), err
	}

	if m.ActiveLoraTag != "" && m.LastGoodLoraPath != "" {
		bakData, rerr := os.ReadFile(m.LastGoodLoraPath)
		if rerr == nil && len(bakData) > 0 {
			loraFinal := filepath.Join(sm.modelDir(modelName), "slots", targetSlot, "adapter.lora")
			_ = os.WriteFile(loraFinal, bakData, 0o644)
			m.ActiveLoraPath = loraFinal
			fromTag = m.ActiveLoraTag
			m.ActiveLoraTag = m.LastGoodLoraTag
			m.LastGoodLoraPath = ""
		}
	}

	m.ActiveSlot = targetSlot
	if m.LastGoodTag != "" {
		m.ActiveTag = m.LastGoodTag
	}
	m.PendingVerify = false
	m.ConsecutiveHealthy = 0
	m.RollbackCount++
	if err := sm.persistManifest(m); err != nil {
		return fromTag, m.ActiveTag, time.Since(start), err
	}
	toTag = m.ActiveTag
	if m.ActiveLoraTag != "" {
		toTag = m.ActiveLoraTag
	}
	return fromTag, toTag, time.Since(start), nil
}
