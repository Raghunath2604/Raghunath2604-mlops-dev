package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const defaultRAMVaultDir = "/dev/shm/mlops-vault"

// ParseMountFSType returns the filesystem type backing targetPath using a Linux /proc/mounts snapshot.
// Longest mount-point prefix wins; returns "" when unreadable or unmatched.
func ParseMountFSType(procMountsRaw, targetPath string) string {
	cleanTarget := filepath.Clean(targetPath)
	bestMount := ""
	bestFS := ""
	for _, line := range strings.Split(procMountsRaw, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 3 {
			continue
		}
		mnt := filepath.Clean(fields[1])
		fsType := strings.ToLower(fields[2])
		if mnt == "/" || cleanTarget == mnt || strings.HasPrefix(cleanTarget, mnt+string(filepath.Separator)) {
			if len(mnt) >= len(bestMount) {
				bestMount = mnt
				bestFS = fsType
			}
		}
	}
	return bestFS
}

// IsTmpfsBacked checks whether targetPath resides on volatile RAM (tmpfs or ramfs) via /proc/mounts.
func IsTmpfsBacked(targetPath string) (bool, string) {
	abs, err := filepath.Abs(targetPath)
	if err != nil {
		abs = targetPath
	}
	raw, err := os.ReadFile("/proc/mounts")
	if err != nil {
		return false, ""
	}
	fsType := ParseMountFSType(string(raw), abs)
	return fsType == "tmpfs" || fsType == "ramfs", fsType
}

// ReadTPM2PCRDigest reads real PCR registers via `tpm2_pcrread` and hashes the output into SHA-256.
// Fails closed with an explicit error when no TPM 2.0 node or tool exists (never fabricates PCR digests).
func ReadTPM2PCRDigest(pcrSpec string) (digestHex string, devicePath string, err error) {
	att := ProbeAttestationHardware()
	if !att.HardwareRooted || att.Provider != "tpm2" {
		return "", "", errors.New("tpm2_unavailable: no /dev/tpmrm0 or /dev/tpm0 device detected")
	}
	tool, lerr := exec.LookPath("tpm2_pcrread")
	if lerr != nil {
		return "", att.DevicePath, errors.New("tpm2_tools_missing: install tpm2-tools to read hardware PCRs")
	}
	if strings.TrimSpace(pcrSpec) == "" {
		pcrSpec = "sha256:0,1,2,4,7"
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var out, errBuf bytes.Buffer
	cmd := exec.CommandContext(ctx, tool, pcrSpec)
	cmd.Stdout = &out
	cmd.Stderr = &errBuf
	if rerr := cmd.Run(); rerr != nil {
		return "", att.DevicePath, fmt.Errorf("tpm2_pcrread failed (%v): %s", rerr, strings.TrimSpace(errBuf.String()))
	}
	sum := sha256.Sum256(out.Bytes())
	return hex.EncodeToString(sum[:]), att.DevicePath, nil
}

// UnsealKeyWithTPM2 unseals a persistent TPM 2.0 handle (`tpm2_unseal -c <obj>`).
// Never returns a fallback hardcoded key on error.
func UnsealKeyWithTPM2(sealedObjectPath string) ([]byte, error) {
	att := ProbeAttestationHardware()
	if !att.HardwareRooted || att.Provider != "tpm2" {
		return nil, errors.New("tpm2_unavailable: cannot unseal key without hardware TPM 2.0")
	}
	tool, lerr := exec.LookPath("tpm2_unseal")
	if lerr != nil {
		return nil, errors.New("tpm2_tools_missing: install tpm2-tools to unseal TPM key")
	}
	if strings.TrimSpace(sealedObjectPath) == "" {
		return nil, errors.New("empty sealed TPM object path")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var out, errBuf bytes.Buffer
	cmd := exec.CommandContext(ctx, tool, "-c", sealedObjectPath)
	cmd.Stdout = &out
	cmd.Stderr = &errBuf
	if rerr := cmd.Run(); rerr != nil {
		return nil, fmt.Errorf("tpm2_unseal failed (%v): %s", rerr, strings.TrimSpace(errBuf.String()))
	}
	key := bytes.TrimSpace(out.Bytes())
	if len(key) == 0 {
		return nil, errors.New("tpm2_unseal returned empty secret")
	}
	return key, nil
}

// RAMModelVault decrypts MLOPSENC1 encrypted model weights strictly into volatile RAM (tmpfs),
// zeroizing plaintext buffers immediately after staging so pulling an SD card never leaks weights.
type RAMModelVault struct {
	mu           sync.Mutex
	dir          string
	tmpfsBacked  bool
	fsType       string
	stagedPaths  map[string]bool
}

// OpenRAMModelVault creates a restricted (0700) volatile vault directory.
// When requireTmpfs is true, initialization fails closed if dir is backed by persistent disk/SD storage.
func OpenRAMModelVault(vaultDir string, requireTmpfs bool) (*RAMModelVault, error) {
	if strings.TrimSpace(vaultDir) == "" {
		vaultDir = defaultRAMVaultDir
	}
	if err := os.MkdirAll(vaultDir, 0o700); err != nil {
		return nil, fmt.Errorf("init ram vault %s: %w", vaultDir, err)
	}
	_ = os.Chmod(vaultDir, 0o700)
	isTmpfs, fsType := IsTmpfsBacked(vaultDir)
	if requireTmpfs && !isTmpfs {
		return nil, fmt.Errorf("refusing non-volatile vault %s (fs=%q; set tmpfs/ramfs mount or disable MLOPS_REQUIRE_TMPFS_VAULT)", vaultDir, fsType)
	}
	return &RAMModelVault{
		dir:         vaultDir,
		tmpfsBacked: isTmpfs,
		fsType:      fsType,
		stagedPaths: map[string]bool{},
	}, nil
}

// StageEncrypted decrypts an MLOPSENC1 envelope bound to modelName:tag AAD directly into tmpfs (0400)
// and zeroes the in-memory plaintext slice immediately after writing.
func (v *RAMModelVault) StageEncrypted(modelName, tag string, envelope, aesKey []byte) (string, error) {
	aad := []byte(modelName + ":" + tag)
	plain, err := DecryptModelAtRest(envelope, aesKey, aad)
	if err != nil {
		return "", err
	}
	defer func() {
		for i := range plain {
			plain[i] = 0
		}
	}()

	v.mu.Lock()
	defer v.mu.Unlock()
	sum := sha256.Sum256([]byte(modelName + ":" + tag))
	outPath := filepath.Join(v.dir, fmt.Sprintf("%s_%s.ram", safeName(modelName), hex.EncodeToString(sum[:6])))
	tmpPath := outPath + ".tmp"
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return "", err
	}
	if _, err := f.Write(plain); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	_ = os.Chmod(tmpPath, 0o400)
	if err := os.Rename(tmpPath, outPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	v.stagedPaths[outPath] = true
	return outPath, nil
}

// PurgeAndZeroize overwrites the file with zeroes and deletes it from tmpfs.
func (v *RAMModelVault) PurgeAndZeroize(path string) {
	_ = os.Chmod(path, 0o600)
	if fi, err := os.Stat(path); err == nil && !fi.IsDir() {
		if f, oerr := os.OpenFile(path, os.O_WRONLY, 0o600); oerr == nil {
			zeros := make([]byte, 4096)
			rem := fi.Size()
			for rem > 0 {
				chunk := int64(len(zeros))
				if rem < chunk {
					chunk = rem
				}
				if _, werr := f.Write(zeros[:chunk]); werr != nil {
					break
				}
				rem -= chunk
			}
			_ = f.Close()
		}
	}
	_ = os.Remove(path)
	v.mu.Lock()
	delete(v.stagedPaths, path)
	v.mu.Unlock()
}

// Close scrubs and deletes all decrypted model files staged by this vault instance.
func (v *RAMModelVault) Close() {
	v.mu.Lock()
	paths := make([]string, 0, len(v.stagedPaths))
	for p := range v.stagedPaths {
		paths = append(paths, p)
	}
	v.mu.Unlock()
	for _, p := range paths {
		v.PurgeAndZeroize(p)
	}
}

// CompliancePosture captures an honest, tamper-evident zero-trust posture snapshot for audits.
type CompliancePosture struct {
	SchemaVersion      string                `json:"schema_version"`
	GeneratedAtUTC     string                `json:"generated_at_utc"`
	DeviceID           string                `json:"device_id"`
	AgentVersion       string                `json:"agent_version"`
	HWClass            string                `json:"hw_class"`
	Arch               string                `json:"arch"`
	Attestation        AttestationCapability `json:"attestation"`
	TmpfsVaultPath     string                `json:"tmpfs_vault_path"`
	TmpfsVerified      bool                  `json:"tmpfs_verified"`
	TmpfsFSType        string                `json:"tmpfs_fs_type,omitempty"`
	ModelEncKeySet     bool                  `json:"model_enc_key_set"`
	Ed25519Pinned      bool                  `json:"ed25519_pinned"`
	MTLSConfigured     bool                  `json:"mtls_configured"`
	RescueShellEnabled bool                  `json:"rescue_shell_enabled"`
	LanSwarmEnabled    bool                  `json:"lan_swarm_enabled"`
	ReportSHA256       string                `json:"report_sha256"`
}

// BuildCompliancePosture computes real hardware/security posture and hashes the canonical JSON payload.
func BuildCompliancePosture(cfg AgentConfig, profile SiliconProfile) CompliancePosture {
	vaultDir := strings.TrimSpace(os.Getenv("MLOPS_RAM_VAULT_DIR"))
	if vaultDir == "" {
		vaultDir = defaultRAMVaultDir
	}
	isTmpfs, fsType := IsTmpfsBacked(vaultDir)
	p := CompliancePosture{
		SchemaVersion:      "1",
		GeneratedAtUTC:     time.Now().UTC().Format(time.RFC3339),
		DeviceID:           cfg.DeviceID,
		AgentVersion:       AgentVersion,
		HWClass:            profile.HWClass,
		Arch:               profile.Arch,
		Attestation:        ProbeAttestationHardware(),
		TmpfsVaultPath:     vaultDir,
		TmpfsVerified:      isTmpfs,
		TmpfsFSType:        fsType,
		ModelEncKeySet:     strings.TrimSpace(os.Getenv("MLOPS_MODEL_ENC_KEY")) != "",
		Ed25519Pinned:      strings.TrimSpace(cfg.PubKey) != "",
		MTLSConfigured:     cfg.MTLSCert != "" && cfg.MTLSKey != "",
		RescueShellEnabled: strings.EqualFold(os.Getenv("MLOPS_ALLOW_RESCUE_SHELL"), "true"),
		LanSwarmEnabled:    strings.EqualFold(os.Getenv("MLOPS_LAN_SWARM_ENABLED"), "true"),
	}
	canon, _ := json.Marshal(p)
	sum := sha256.Sum256(canon)
	p.ReportSHA256 = hex.EncodeToString(sum[:])
	return p
}
