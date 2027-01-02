package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	rescueMaxOutputBytes = 64 * 1024 // 64 KiB cap per command
	rescueMaxTimeout     = 30 * time.Second
	rescueMaxSessionTTL  = 15 * time.Minute
)

// RescueCommand represents a single outbound-polled diagnostic command from an RBAC-authorized operator.
type RescueCommand struct {
	SessionID string   `json:"session_id"`
	CommandID string   `json:"command_id"`
	Actor     string   `json:"actor"`
	Argv      []string `json:"argv"`
	TimeoutS  int      `json:"timeout_s,omitempty"`
	ExpiresAt string   `json:"expires_at"`
}

// RescueResult captures bounded stdout/stderr, exit code, and SHA-256 digest of output.
type RescueResult struct {
	SessionID    string `json:"session_id"`
	CommandID    string `json:"command_id"`
	DeviceID     string `json:"device_id"`
	ExitCode     int    `json:"exit_code"`
	Output       string `json:"output"`
	OutputSHA256 string `json:"output_sha256"`
	Truncated    bool   `json:"truncated,omitempty"`
	Rejected     bool   `json:"rejected,omitempty"`
	Reason       string `json:"reason,omitempty"`
	ExecutedAt   string `json:"executed_at"`
}

// RescueAuditEntry forms an append-only SHA-256 hash-chained local audit trail under <stateDir>/rescue_audit.jsonl.
type RescueAuditEntry struct {
	Seq          int64    `json:"seq"`
	TimestampUTC string   `json:"ts"`
	SessionID    string   `json:"session_id"`
	CommandID    string   `json:"command_id"`
	Actor        string   `json:"actor"`
	Argv         []string `json:"argv"`
	ExitCode     int      `json:"exit_code"`
	Rejected     bool     `json:"rejected"`
	Reason       string   `json:"reason,omitempty"`
	OutputSHA256 string   `json:"output_sha256"`
	PrevHash     string   `json:"prev_hash"`
	EntryHash    string   `json:"entry_hash"`
}

// Readonly diagnostic binaries allowed without shell wrapper in default "readonly" rescue mode.
var rescueReadonlyAllowlist = map[string]bool{
	"uptime":     true,
	"df":         true,
	"free":       true,
	"ps":         true,
	"uname":      true,
	"date":       true,
	"whoami":     true,
	"ls":         true,
	"nvidia-smi": true,
	"vcgencmd":   true,
	"journalctl": true,
	"systemctl":  true,
	"cat":        true,
}

// ValidateRescueCommand enforces strict allowlist rules in "readonly" mode and blocks shell/metachar abuse.
func ValidateRescueCommand(argv []string, mode string) error {
	if len(argv) == 0 || strings.TrimSpace(argv[0]) == "" {
		return errors.New("empty rescue argv")
	}
	bin := filepath.Base(argv[0])
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case "", "readonly":
		if !rescueReadonlyAllowlist[bin] {
			return fmt.Errorf("command %q blocked by readonly rescue allowlist", bin)
		}
		// Never permit shell metacharacters or mutating subcommands inside readonly diagnostics.
		if bin == "systemctl" && len(argv) > 1 {
			sub := strings.ToLower(argv[1])
			if sub != "status" && sub != "is-active" && sub != "list-units" {
				return fmt.Errorf("systemctl subcommand %q blocked in readonly mode", argv[1])
			}
		}
		if bin == "cat" {
			for _, arg := range argv[1:] {
				if !strings.HasPrefix(arg, "/proc/") && !strings.HasPrefix(arg, "/sys/") {
					return fmt.Errorf("cat path %q blocked in readonly mode (only /proc and /sys allowed)", arg)
				}
			}
		}
	case "exec":
		// Opt-in full exec mode still blocks empty executable strings.
	default:
		return fmt.Errorf("invalid rescue mode %q", mode)
	}
	return nil
}

// RescueAuditLog persists a tamper-evident append-only hash-chained JSONL log.
type RescueAuditLog struct {
	mu       sync.Mutex
	path     string
	seq      int64
	prevHash string
}

// OpenRescueAuditLog loads the tail hash from <stateDir>/rescue_audit.jsonl.
func OpenRescueAuditLog(stateDir string) (*RescueAuditLog, error) {
	if err := os.MkdirAll(stateDir, 0o755); err != nil {
		return nil, err
	}
	p := filepath.Join(stateDir, "rescue_audit.jsonl")
	l := &RescueAuditLog{
		path:     p,
		prevHash: strings.Repeat("0", 64),
	}
	if raw, err := os.ReadFile(p); err == nil {
		lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
		for i := len(lines) - 1; i >= 0; i-- {
			line := strings.TrimSpace(lines[i])
			if line == "" {
				continue
			}
			var last RescueAuditEntry
			if json.Unmarshal([]byte(line), &last) == nil && last.EntryHash != "" {
				l.seq = last.Seq
				l.prevHash = last.EntryHash
				break
			}
		}
	}
	return l, nil
}

func computeRescueEntryHash(e RescueAuditEntry) string {
	e.EntryHash = ""
	b, _ := json.Marshal(e)
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// Append writes a new hash-chained entry and fsyncs it before returning.
func (l *RescueAuditLog) Append(cmd RescueCommand, res RescueResult) (RescueAuditEntry, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	entry := RescueAuditEntry{
		Seq:          l.seq + 1,
		TimestampUTC: res.ExecutedAt,
		SessionID:    cmd.SessionID,
		CommandID:    cmd.CommandID,
		Actor:        cmd.Actor,
		Argv:         cmd.Argv,
		ExitCode:     res.ExitCode,
		Rejected:     res.Rejected,
		Reason:       res.Reason,
		OutputSHA256: res.OutputSHA256,
		PrevHash:     l.prevHash,
	}
	entry.EntryHash = computeRescueEntryHash(entry)
	raw, err := json.Marshal(entry)
	if err != nil {
		return RescueAuditEntry{}, err
	}
	f, err := os.OpenFile(l.path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return RescueAuditEntry{}, err
	}
	if _, err := f.Write(append(raw, '\n')); err != nil {
		_ = f.Close()
		return RescueAuditEntry{}, err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		return RescueAuditEntry{}, err
	}
	if err := f.Close(); err != nil {
		return RescueAuditEntry{}, err
	}
	l.seq = entry.Seq
	l.prevHash = entry.EntryHash
	return entry, nil
}

// ExecuteRescueCommand validates TTL, allowlist, and executes argv directly (no shell wrapper)
// with bounded timeout/output, appending a hash-chained record to auditLog.
// Rescue sessions stay disabled unless caller explicitly opts in via MLOPS_ALLOW_RESCUE_SHELL=true.
func ExecuteRescueCommand(cmd RescueCommand, deviceID, mode string, enabled bool, auditLog *RescueAuditLog) RescueResult {
	res := RescueResult{
		SessionID:  cmd.SessionID,
		CommandID:  cmd.CommandID,
		DeviceID:   deviceID,
		ExitCode:   -1,
		ExecutedAt: time.Now().UTC().Format(time.RFC3339),
	}
	finalize := func() RescueResult {
		sum := sha256.Sum256([]byte(res.Output))
		res.OutputSHA256 = hex.EncodeToString(sum[:])
		if auditLog != nil {
			_, _ = auditLog.Append(cmd, res)
		}
		return res
	}

	if !enabled {
		res.Rejected = true
		res.Reason = "rescue_shell_disabled"
		return finalize()
	}
	if strings.TrimSpace(cmd.ExpiresAt) != "" {
		exp, err := time.Parse(time.RFC3339, cmd.ExpiresAt)
		if err != nil || time.Now().UTC().After(exp) || exp.Sub(time.Now().UTC()) > rescueMaxSessionTTL+time.Minute {
			res.Rejected = true
			res.Reason = "rescue_session_expired_or_invalid_ttl"
			return finalize()
		}
	}
	if err := ValidateRescueCommand(cmd.Argv, mode); err != nil {
		res.Rejected = true
		res.Reason = err.Error()
		return finalize()
	}

	timeout := 15 * time.Second
	if cmd.TimeoutS > 0 {
		timeout = time.Duration(cmd.TimeoutS) * time.Second
		if timeout > rescueMaxTimeout {
			timeout = rescueMaxTimeout
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	var buf bytes.Buffer
	ec := exec.CommandContext(ctx, cmd.Argv[0], cmd.Argv[1:]...)
	ec.Stdout = &buf
	ec.Stderr = &buf
	err := ec.Run()
	raw := buf.Bytes()
	if len(raw) > rescueMaxOutputBytes {
		raw = raw[:rescueMaxOutputBytes]
		res.Truncated = true
	}
	res.Output = string(raw)

	if ctx.Err() == context.DeadlineExceeded {
		res.Reason = fmt.Sprintf("timeout_after_%s", timeout)
		res.ExitCode = 124
		return finalize()
	}
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
			res.ExitCode = exitErr.ExitCode()
		} else {
			res.Reason = err.Error()
		}
		return finalize()
	}
	res.ExitCode = 0
	return finalize()
}

// RunRescuePollOnce performs a single outbound HTTPS long-poll to /v1/rescue/poll,
// executes an authorized diagnostic command when enabled, and posts the bounded result to /v1/rescue/result.
// Returns (true, nil) when a command was processed, (false, nil) when idle or disabled.
func RunRescuePollOnce(client *http.Client, apiURL, apiKey, deviceID, mode string, enabled bool, auditLog *RescueAuditLog) (bool, error) {
	if !enabled {
		return false, nil
	}
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	pollURL := fmt.Sprintf("%s/rescue/poll?device_id=%s", strings.TrimRight(apiURL, "/"), url.QueryEscape(deviceID))
	req, err := http.NewRequest("GET", pollURL, nil)
	if err != nil {
		return false, err
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	resp, err := client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNoContent || resp.StatusCode == http.StatusNotFound {
		return false, nil
	}
	if resp.StatusCode >= 300 {
		return false, fmt.Errorf("rescue poll HTTP %d", resp.StatusCode)
	}
	var env struct {
		Command *RescueCommand `json:"command"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&env); err != nil || env.Command == nil {
		return false, nil
	}
	res := ExecuteRescueCommand(*env.Command, deviceID, mode, enabled, auditLog)
	body, _ := json.Marshal(res)
	postReq, err := http.NewRequest("POST", strings.TrimRight(apiURL, "/")+"/rescue/result", bytes.NewReader(body))
	if err != nil {
		return true, err
	}
	postReq.Header.Set("Authorization", "Bearer "+apiKey)
	postReq.Header.Set("Content-Type", "application/json")
	postResp, perr := client.Do(postReq)
	if perr != nil {
		return true, perr
	}
	postResp.Body.Close()
	return true, nil
}
