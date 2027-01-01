package main

import (
	"archive/tar"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	defaultDiskMultiplier = 2.5
	defaultMinInodes      = uint64(64)
	maxAirgapFileBytes    = 512 * 1024 * 1024 // 512 MiB cap for in-memory bundle staging
)

// CheckDiskPreflight guarantees free bytes >= ceil(artifactBytes * multiplier) and free inodes >= minInodes
// before downloading or extracting an update, preventing mid-write ENOSPC corruption.
func CheckDiskPreflight(dir string, artifactBytes int64, multiplier float64, minInodes uint64) error {
	if multiplier <= 0 {
		multiplier = defaultDiskMultiplier
	}
	if minInodes == 0 {
		minInodes = defaultMinInodes
	}
	target := dir
	if err := os.MkdirAll(target, 0o755); err != nil {
		return fmt.Errorf("disk preflight mkdir %s: %w", target, err)
	}
	freeBytes, freeInodes, hasInodes, err := queryDiskSpace(target)
	if err != nil {
		return fmt.Errorf("disk preflight statfs %s: %w", target, err)
	}
	var required uint64
	if artifactBytes > 0 {
		required = uint64(math.Ceil(float64(artifactBytes) * multiplier))
	}
	if required > 0 && freeBytes < required {
		return fmt.Errorf("insufficient disk space in %s: free=%s required=%s (%.1fx artifact %s)",
			target, FormatSizeHuman(int64(freeBytes)), FormatSizeHuman(int64(required)), multiplier, FormatSizeHuman(artifactBytes))
	}
	if hasInodes && freeInodes < minInodes {
		return fmt.Errorf("insufficient free inodes in %s: free=%d required=%d", target, freeInodes, minInodes)
	}
	return nil
}

// DownloadResumable streams an artifact to partPath using HTTP Range requests across flaky cellular/LTE drops.
// It validates ETag via If-Range when present, falls back cleanly on 200 OK or 416, and deletes partPath on success.
func DownloadResumable(client *http.Client, urlStr, authHeader, partPath string, maxRetries int) ([]byte, http.Header, error) {
	if client == nil {
		client = &http.Client{Timeout: 120 * time.Second}
	}
	if maxRetries <= 0 {
		maxRetries = 3
	}
	if err := os.MkdirAll(filepath.Dir(partPath), 0o755); err != nil {
		return nil, nil, err
	}
	etagPath := partPath + ".etag"
	var lastErr error
	var lastHeaders http.Header

	for attempt := 0; attempt < maxRetries; attempt++ {
		var offset int64
		if st, serr := os.Stat(partPath); serr == nil {
			offset = st.Size()
		}
		etag := ""
		if b, rerr := os.ReadFile(etagPath); rerr == nil {
			etag = strings.TrimSpace(string(b))
		}

		req, err := http.NewRequest("GET", urlStr, nil)
		if err != nil {
			return nil, nil, err
		}
		if authHeader != "" {
			req.Header.Set("Authorization", authHeader)
		}
		if offset > 0 {
			req.Header.Set("Range", fmt.Sprintf("bytes=%d-", offset))
			if etag != "" {
				req.Header.Set("If-Range", etag)
			}
		}

		resp, err := client.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		lastHeaders = resp.Header.Clone()
		if newETag := strings.TrimSpace(resp.Header.Get("ETag")); newETag != "" && resp.StatusCode == http.StatusOK {
			_ = os.WriteFile(etagPath, []byte(newETag), 0o600)
		} else if newETag := strings.TrimSpace(resp.Header.Get("ETag")); newETag != "" && etag == "" {
			_ = os.WriteFile(etagPath, []byte(newETag), 0o600)
		}

		if resp.StatusCode == http.StatusRequestedRangeNotSatisfiable {
			resp.Body.Close()
			_ = os.Remove(partPath)
			_ = os.Remove(etagPath)
			lastErr = fmt.Errorf("download HTTP 416 reset partial buffer")
			continue
		}
		if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
			resp.Body.Close()
			lastErr = fmt.Errorf("download failed HTTP %d", resp.StatusCode)
			if resp.StatusCode >= 400 && resp.StatusCode < 500 && resp.StatusCode != http.StatusTooManyRequests {
				return nil, lastHeaders, lastErr
			}
			continue
		}

		flags := os.O_CREATE | os.O_WRONLY
		if resp.StatusCode == http.StatusPartialContent && offset > 0 {
			flags |= os.O_APPEND
		} else {
			flags |= os.O_TRUNC
		}
		f, oerr := os.OpenFile(partPath, flags, 0o600)
		if oerr != nil {
			resp.Body.Close()
			return nil, lastHeaders, oerr
		}
		_, copyErr := io.Copy(f, resp.Body)
		closeErr := f.Close()
		resp.Body.Close()
		if copyErr != nil {
			lastErr = copyErr
			continue
		}
		if closeErr != nil {
			lastErr = closeErr
			continue
		}

		data, rerr := os.ReadFile(partPath)
		if rerr != nil {
			return nil, lastHeaders, rerr
		}
		_ = os.Remove(partPath)
		_ = os.Remove(etagPath)
		return data, lastHeaders, nil
	}
	return nil, lastHeaders, lastErr
}

func parseWeekdayToken(tok string) (time.Weekday, error) {
	switch strings.ToLower(strings.TrimSpace(tok)) {
	case "sun", "sunday":
		return time.Sunday, nil
	case "mon", "monday":
		return time.Monday, nil
	case "tue", "tues", "tuesday":
		return time.Tuesday, nil
	case "wed", "wednesday":
		return time.Wednesday, nil
	case "thu", "thur", "thurs", "thursday":
		return time.Thursday, nil
	case "fri", "friday":
		return time.Friday, nil
	case "sat", "saturday":
		return time.Saturday, nil
	default:
		return 0, fmt.Errorf("invalid weekday %q in maintenance window", tok)
	}
}

func parseClockMinutes(s string) (int, error) {
	parts := strings.Split(strings.TrimSpace(s), ":")
	if len(parts) != 2 {
		return 0, fmt.Errorf("invalid time %q (expected HH:MM)", s)
	}
	hh, err := strconv.Atoi(parts[0])
	if err != nil || hh < 0 || hh > 23 {
		return 0, fmt.Errorf("invalid hour in %q", s)
	}
	mm, err := strconv.Atoi(parts[1])
	if err != nil || mm < 0 || mm > 59 {
		return 0, fmt.Errorf("invalid minute in %q", s)
	}
	return hh*60 + mm, nil
}

// IsWithinMaintenanceWindow evaluates timezone-aware windows such as "Sun 02:00-04:00",
// "Mon-Fri 22:00-04:00" (overnight), "Sat,Sun 00:00-06:00", or "02:00-04:00" (daily).
// An empty windowSpec allows rollouts at any time.
func IsWithinMaintenanceWindow(now time.Time, windowSpec, tzName string) (bool, string, error) {
	spec := strings.TrimSpace(windowSpec)
	if spec == "" {
		return true, "unrestricted", nil
	}
	loc := time.UTC
	if strings.TrimSpace(tzName) != "" {
		loaded, err := time.LoadLocation(strings.TrimSpace(tzName))
		if err != nil {
			return false, "", fmt.Errorf("invalid maintenance timezone %q: %w", tzName, err)
		}
		loc = loaded
	}
	localNow := now.In(loc)

	fields := strings.Fields(spec)
	var allowedDays map[time.Weekday]bool
	var rangeStr string
	switch len(fields) {
	case 1:
		rangeStr = fields[0]
	case 2:
		allowedDays = map[time.Weekday]bool{}
		for _, part := range strings.Split(fields[0], ",") {
			if strings.Contains(part, "-") {
				bounds := strings.SplitN(part, "-", 2)
				startDay, err := parseWeekdayToken(bounds[0])
				if err != nil {
					return false, "", err
				}
				endDay, err := parseWeekdayToken(bounds[1])
				if err != nil {
					return false, "", err
				}
				for d := 0; d < 7; d++ {
					wd := (startDay + time.Weekday(d)) % 7
					allowedDays[wd] = true
					if wd == endDay {
						break
					}
				}
			} else {
				wd, err := parseWeekdayToken(part)
				if err != nil {
					return false, "", err
				}
				allowedDays[wd] = true
			}
		}
		rangeStr = fields[1]
	default:
		return false, "", fmt.Errorf("invalid maintenance window %q", windowSpec)
	}

	clockParts := strings.SplitN(rangeStr, "-", 2)
	if len(clockParts) != 2 {
		return false, "", fmt.Errorf("invalid time range %q (expected HH:MM-HH:MM)", rangeStr)
	}
	startMin, err := parseClockMinutes(clockParts[0])
	if err != nil {
		return false, "", err
	}
	endMin, err := parseClockMinutes(clockParts[1])
	if err != nil {
		return false, "", err
	}
	curMin := localNow.Hour()*60 + localNow.Minute()
	curDay := localNow.Weekday()

	if startMin == endMin {
		dayOK := allowedDays == nil || allowedDays[curDay]
		return dayOK, fmt.Sprintf("%s (%s %s)", spec, loc.String(), localNow.Format("Mon 15:04")), nil
	}
	if startMin < endMin {
		dayOK := allowedDays == nil || allowedDays[curDay]
		return dayOK && curMin >= startMin && curMin < endMin,
			fmt.Sprintf("window %s (%s now=%s)", spec, loc.String(), localNow.Format("Mon 15:04")), nil
	}
	// Overnight wrap (e.g. 22:00-04:00): post-midnight belongs to previous day's window start.
	if curMin >= startMin {
		dayOK := allowedDays == nil || allowedDays[curDay]
		return dayOK, fmt.Sprintf("window %s (%s now=%s)", spec, loc.String(), localNow.Format("Mon 15:04")), nil
	}
	if curMin < endMin {
		prevDay := (curDay + 6) % 7
		dayOK := allowedDays == nil || allowedDays[prevDay]
		return dayOK, fmt.Sprintf("window %s (%s now=%s)", spec, loc.String(), localNow.Format("Mon 15:04")), nil
	}
	return false, fmt.Sprintf("outside window %s (%s now=%s)", spec, loc.String(), localNow.Format("Mon 15:04")), nil
}

// RunHealthHook executes a customer-defined post-swap verification command directly (no shell wrapper)
// with a hard timeout and model context environment variables. Non-zero exit rejects the rollout.
func RunHealthHook(hookCmd string, timeout time.Duration, envVars map[string]string) error {
	tokens := strings.Fields(strings.TrimSpace(hookCmd))
	if len(tokens) == 0 {
		return nil
	}
	if timeout <= 0 {
		timeout = 30 * time.Second
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	cmd := exec.CommandContext(ctx, tokens[0], tokens[1:]...)
	env := os.Environ()
	for k, v := range envVars {
		env = append(env, k+"="+v)
	}
	cmd.Env = env
	var out bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &out
	err := cmd.Run()
	if ctx.Err() == context.DeadlineExceeded {
		return fmt.Errorf("health hook timed out after %s", timeout)
	}
	if err != nil {
		msg := strings.TrimSpace(out.String())
		if len(msg) > 240 {
			msg = msg[len(msg)-240:]
		}
		if msg != "" {
			return fmt.Errorf("health hook failed (%v): %s", err, msg)
		}
		return fmt.Errorf("health hook failed: %w", err)
	}
	return nil
}

type airgapBundleManifest struct {
	ArtifactManifest
	ArtifactFile string `json:"artifact_file,omitempty"`
}

func safeBundleEntryName(name string) (string, error) {
	clean := filepath.Clean(strings.TrimPrefix(name, "./"))
	if clean == "." || clean == "" || filepath.IsAbs(clean) || strings.HasPrefix(clean, "..") || strings.Contains(clean, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("unsafe bundle entry path %q", name)
	}
	return filepath.Base(clean), nil
}

// ApplyAirgapBundle verifies and atomically activates an offline USB/LAN directory or .tar bundle
// containing manifest.json + the referenced model binary, with zero network calls.
func ApplyAirgapBundle(bundlePath string, slots *SlotManager, pubKey, healthHook string, hookTimeout time.Duration) (SlotManifest, error) {
	info, err := os.Stat(bundlePath)
	if err != nil {
		return SlotManifest{}, fmt.Errorf("airgap bundle stat: %w", err)
	}
	var manifestRaw []byte
	files := map[string][]byte{}

	if info.IsDir() {
		manifestRaw, err = os.ReadFile(filepath.Join(bundlePath, "manifest.json"))
		if err != nil {
			return SlotManifest{}, fmt.Errorf("missing manifest.json in bundle dir: %w", err)
		}
		entries, derr := os.ReadDir(bundlePath)
		if derr != nil {
			return SlotManifest{}, derr
		}
		for _, e := range entries {
			if e.IsDir() || e.Name() == "manifest.json" {
				continue
			}
			fi, ferr := e.Info()
			if ferr != nil || fi.Size() > maxAirgapFileBytes {
				continue
			}
			b, rerr := os.ReadFile(filepath.Join(bundlePath, e.Name()))
			if rerr == nil {
				files[e.Name()] = b
			}
		}
	} else {
		f, oerr := os.Open(bundlePath)
		if oerr != nil {
			return SlotManifest{}, oerr
		}
		defer f.Close()
		tr := tar.NewReader(f)
		for {
			hdr, nerr := tr.Next()
			if errors.Is(nerr, io.EOF) {
				break
			}
			if nerr != nil {
				return SlotManifest{}, fmt.Errorf("read airgap tar: %w", nerr)
			}
			if hdr.Typeflag != tar.TypeReg {
				continue
			}
			cleanName, serr := safeBundleEntryName(hdr.Name)
			if serr != nil {
				return SlotManifest{}, serr
			}
			if hdr.Size > maxAirgapFileBytes {
				return SlotManifest{}, fmt.Errorf("airgap entry %s exceeds %d byte cap", cleanName, maxAirgapFileBytes)
			}
			b, rerr := io.ReadAll(io.LimitReader(tr, maxAirgapFileBytes+1))
			if rerr != nil {
				return SlotManifest{}, rerr
			}
			if cleanName == "manifest.json" {
				manifestRaw = b
			} else {
				files[cleanName] = b
			}
		}
	}

	if len(manifestRaw) == 0 {
		return SlotManifest{}, errors.New("airgap bundle missing manifest.json")
	}
	var bm airgapBundleManifest
	if err := json.Unmarshal(manifestRaw, &bm); err != nil {
		return SlotManifest{}, fmt.Errorf("invalid manifest.json: %w", err)
	}
	if bm.ModelName == "" || bm.Tag == "" {
		return SlotManifest{}, errors.New("manifest.json missing name or tag")
	}
	if strings.TrimSpace(pubKey) == "" && os.Getenv("MLOPS_ALLOW_UNSIGNED_OTA") != "true" {
		return SlotManifest{}, errors.New("refusing unsigned airgap bundle: no pinned Ed25519 public key configured")
	}

	var payload []byte
	if bm.ArtifactFile != "" {
		baseName, serr := safeBundleEntryName(bm.ArtifactFile)
		if serr != nil {
			return SlotManifest{}, serr
		}
		var ok bool
		payload, ok = files[baseName]
		if !ok {
			return SlotManifest{}, fmt.Errorf("manifest references missing artifact_file %q", baseName)
		}
	} else if len(files) == 1 {
		for _, v := range files {
			payload = v
		}
	} else {
		return SlotManifest{}, errors.New("airgap bundle must specify artifact_file when containing multiple files")
	}

	if err := CheckDiskPreflight(slots.baseDir, int64(len(payload)), defaultDiskMultiplier, defaultMinInodes); err != nil {
		return SlotManifest{}, err
	}
	if bm.SHA256 != "" {
		sum := sha256.Sum256(payload)
		if !strings.EqualFold(hex.EncodeToString(sum[:]), strings.TrimSpace(bm.SHA256)) {
			return SlotManifest{}, fmt.Errorf("airgap artifact sha256 mismatch")
		}
	}

	sm, err := slots.StageAndActivate(bm.ArtifactManifest, payload, pubKey)
	if err != nil {
		return SlotManifest{}, err
	}
	if strings.TrimSpace(healthHook) != "" {
		hookEnv := map[string]string{
			"MLOPS_MODEL_NAME":  sm.ModelName,
			"MLOPS_MODEL_TAG":   sm.ActiveTag,
			"MLOPS_ACTIVE_SLOT": sm.ActiveSlot,
			"MLOPS_MODEL_PATH":  slots.ActiveRuntimePath(sm.ModelName),
		}
		if herr := RunHealthHook(healthHook, hookTimeout, hookEnv); herr != nil {
			_, _, _, rbErr := slots.Rollback(sm.ModelName)
			if rbErr != nil {
				return SlotManifest{}, fmt.Errorf("airgap post-swap hook failed (%v) and rollback failed (%v)", herr, rbErr)
			}
			return SlotManifest{}, fmt.Errorf("airgap post-swap hook failed, rolled back to previous slot: %w", herr)
		}
	}
	return *sm, nil
}

// DiffPeripherals returns any device nodes (cameras, CAN interfaces, SPI/I2C/serial) present before an update
// that disappeared afterward.
func DiffPeripherals(before, after []string) []string {
	afterSet := make(map[string]bool, len(after))
	for _, a := range after {
		afterSet[a] = true
	}
	var lost []string
	seen := make(map[string]bool)
	for _, b := range before {
		if b != "" && !afterSet[b] && !seen[b] {
			seen[b] = true
			lost = append(lost, b)
		}
	}
	sort.Strings(lost)
	return lost
}

// TryDownloadFromLANPeers attempts to fetch a model artifact from local warehouse cache URLs
// (e.g. MLOPS_LAN_CACHE_URL="http://cache-01.lan:8080,http://cache-02.lan:8080") before spending WAN bandwidth.
// Never trusts a LAN peer: requires non-empty expectedSHA256 and verifies exact content digest match.
func TryDownloadFromLANPeers(client *http.Client, peerURLs []string, modelName, tag, expectedSHA256 string) ([]byte, string, error) {
	want := strings.ToLower(strings.TrimSpace(expectedSHA256))
	if want == "" {
		return nil, "", errors.New("refusing LAN peer pull without expected sha256 digest")
	}
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	var lastErr error
	for _, rawPeer := range peerURLs {
		base := strings.TrimRight(strings.TrimSpace(rawPeer), "/")
		if base == "" {
			continue
		}
		target := fmt.Sprintf("%s/models/%s/%s", base, modelName, tag)
		req, err := http.NewRequest("GET", target, nil)
		if err != nil {
			lastErr = err
			continue
		}
		resp, err := client.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		if resp.StatusCode != http.StatusOK {
			resp.Body.Close()
			lastErr = fmt.Errorf("lan peer %s HTTP %d", base, resp.StatusCode)
			continue
		}
		data, rerr := io.ReadAll(io.LimitReader(resp.Body, maxAirgapFileBytes+1))
		resp.Body.Close()
		if rerr != nil {
			lastErr = rerr
			continue
		}
		if len(data) > maxAirgapFileBytes {
			lastErr = fmt.Errorf("lan peer %s exceeded size cap", base)
			continue
		}
		sum := sha256.Sum256(data)
		got := hex.EncodeToString(sum[:])
		if !strings.EqualFold(got, want) {
			lastErr = fmt.Errorf("lan peer %s sha256 mismatch (got %s want %s)", base, got, want)
			continue
		}
		return data, base, nil
	}
	if lastErr == nil {
		lastErr = errors.New("no valid LAN cache peers configured")
	}
	return nil, "", lastErr
}
