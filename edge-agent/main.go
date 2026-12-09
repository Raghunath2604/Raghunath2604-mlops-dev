package main

import (
	"bytes"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"math/rand"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// AgentVersion is stamped at build time via -ldflags "-X main.AgentVersion=...".
var AgentVersion = "0.7.0"

var startTime = time.Now()

type AgentConfig struct {
	APIKey           string
	APIURL           string
	DeviceID         string
	StateDir         string
	LocalAddr        string
	PubKey           string
	RunnerBin        string
	PreferredRuntime string
	SyncInterval     time.Duration
	MTLSCert         string
	MTLSKey          string
	MTLSCA           string
}

func loadConfig() AgentConfig {
	apiURL := strings.TrimRight(getEnvOr("MLOPS_API_URL", "https://mlopsde.me/v1"), "/")
	stateDir := getEnvOr("MLOPS_STATE_DIR", defaultStateDir())
	syncSec := 30
	if rawSec := strings.TrimSpace(os.Getenv("MLOPS_SYNC_INTERVAL")); rawSec != "" {
		if parsed, err := strconv.Atoi(rawSec); err == nil && parsed >= 5 {
			syncSec = parsed
		}
	}
	return AgentConfig{
		APIKey:           os.Getenv("MLOPS_API_KEY"),
		APIURL:           apiURL,
		DeviceID:         resolveDeviceID(stateDir),
		StateDir:         stateDir,
		LocalAddr:        getEnvOr("MLOPS_LOCAL_ADDR", "127.0.0.1:9109"),
		PubKey:           os.Getenv("MLOPS_ED25519_PUBKEY"),
		RunnerBin:        os.Getenv("MLOPS_RUNNER_BIN"),
		PreferredRuntime: strings.TrimSpace(os.Getenv("MLOPS_PREFERRED_RUNTIME")),
		SyncInterval:     time.Duration(syncSec) * time.Second,
		MTLSCert:         strings.TrimSpace(os.Getenv("MLOPS_MTLS_CERT")),
		MTLSKey:          strings.TrimSpace(os.Getenv("MLOPS_MTLS_KEY")),
		MTLSCA:           strings.TrimSpace(os.Getenv("MLOPS_MTLS_CA")),
	}
}

// newControlPlaneClient returns an HTTP client configured with optional mTLS client certificates
// and custom control-plane root CA when MLOPS_MTLS_CERT / MLOPS_MTLS_KEY / MLOPS_MTLS_CA are set.
func newControlPlaneClient(cfg AgentConfig, timeout time.Duration) *http.Client {
	if cfg.MTLSCert == "" && cfg.MTLSCA == "" {
		return &http.Client{Timeout: timeout}
	}
	tlsCfg := &tls.Config{MinVersion: tls.VersionTLS12}
	if cfg.MTLSCert != "" && cfg.MTLSKey != "" {
		if cert, err := tls.LoadX509KeyPair(cfg.MTLSCert, cfg.MTLSKey); err == nil {
			tlsCfg.Certificates = []tls.Certificate{cert}
		} else {
			log.Printf("[mTLS] Warning loading client cert/key: %v", err)
		}
	}
	if cfg.MTLSCA != "" {
		if caPEM, err := os.ReadFile(cfg.MTLSCA); err == nil {
			pool := x509.NewCertPool()
			if pool.AppendCertsFromPEM(caPEM) {
				tlsCfg.RootCAs = pool
			}
		}
	}
	return &http.Client{
		Timeout:   timeout,
		Transport: &http.Transport{TLSClientConfig: tlsCfg},
	}
}

// nextSyncBackoff computes exponential backoff with +/-20% jitter capped at 5 minutes.
func nextSyncBackoff(base time.Duration, failures int) time.Duration {
	if base <= 0 {
		base = 30 * time.Second
	}
	if failures <= 0 {
		return base
	}
	shift := failures
	if shift > 4 {
		shift = 4
	}
	d := base * time.Duration(1<<shift)
	if d > 5*time.Minute {
		d = 5 * time.Minute
	}
	jitterRange := float64(d) * 0.2
	jitter := time.Duration((rand.Float64()*2 - 1) * jitterRange)
	return d + jitter
}

func defaultStateDir() string {
	if _, err := os.Stat("/var/lib"); err == nil {
		return "/var/lib/mlops"
	}
	return filepath.Join(".", ".mlops-state")
}

func resolveDeviceID(stateDir string) string {
	if id := strings.TrimSpace(os.Getenv("MLOPS_DEVICE_ID")); id != "" {
		return id
	}
	if b, err := os.ReadFile("/etc/machine-id"); err == nil {
		if id := strings.TrimSpace(string(b)); id != "" {
			return "dev_" + id[:minInt(12, len(id))]
		}
	}
	host, _ := os.Hostname()
	if host != "" {
		return "edge_" + safeName(host)
	}
	return "dev_edge_node"
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func main() {
	showVer := flag.Bool("version", false, "Print version and exit")
	runProbe := flag.Bool("probe", false, "Run multi-silicon hardware auto-probe and exit")
	flag.Parse()

	if *showVer {
		fmt.Printf("mlops-agent v%s\n", AgentVersion)
		return
	}

	profile := ProbeHardware(osFSReader{})
	if *runProbe {
		out, _ := json.MarshalIndent(profile, "", "  ")
		fmt.Println(string(out))
		return
	}

	cfg := loadConfig()
	if cfg.PreferredRuntime != "" {
		profile.PreferredFormat = cfg.PreferredRuntime
	}
	log.Printf("Starting mlopsde.me Edge Agent v%s hw=%s arch=%s format=%s gguf=%v lora=%v",
		AgentVersion, profile.HWClass, profile.Arch, profile.PreferredFormat, profile.SupportsGGUF, profile.SupportsLoRASwap)

	cgCfg := DefaultCgroupConfig()
	if err := EnsureCgroupV2(cgCfg); err != nil {
		log.Printf("cgroups v2 init info (non-root/host fallback): %v", err)
	}

	st, err := OpenStore(cfg.StateDir)
	if err != nil {
		log.Fatalf("Failed to initialize SQLite WAL store: %v", err)
	}
	defer st.Close()

	slots, err := NewSlotManager(cfg.StateDir)
	if err != nil {
		log.Fatalf("Failed to initialize A/B slot manager: %v", err)
	}

	wd := NewDriftWatchdog(DefaultDriftConfig(), BaselineDistribution())
	rm := NewRuntimeManager(cfg.DeviceID, cgCfg, slots, wd, st)
	rm.runnerBin = cfg.RunnerBin
	for _, bm := range slots.ScanBootState() {
		binPath := slots.ActiveBinaryPath(bm.ModelName)
		if binPath == "" {
			continue
		}
		rm.activeModel = bm.ModelName
		rm.activeTag = bm.ActiveTag
		rm.activeSlot = bm.ActiveSlot
		rm.loraPath = bm.ActiveLoraPath
		log.Printf("[BOOT] Restoring persisted model %s:%s from Slot %s (%s)", bm.ModelName, bm.ActiveTag, bm.ActiveSlot, binPath)
		if lerr := rm.LaunchRunner(cfg.RunnerBin, binPath, bm.ActiveLoraPath); lerr != nil {
			log.Printf("[BOOT] Runner launch warn for %s: %v", bm.ModelName, lerr)
		}
	}

	notifier := NewSystemdNotifier()
	if err := notifier.Ready(fmt.Sprintf("mlops-agent v%s ready on %s", AgentVersion, profile.HWClass)); err != nil {
		log.Printf("sd_notify ready warn: %v", err)
	}

	// Start localhost telemetry/health ingress server for local runtime integrations.
	srv := &http.Server{
		Addr:              cfg.LocalAddr,
		Handler:           rm.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
	}
	go func() {
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Printf("Local telemetry listener error (%s): %v", cfg.LocalAddr, err)
		}
	}()

	// Fetch Ed25519 control-plane signing key if not injected via env.
	if cfg.PubKey == "" {
		if key, err := fetchPublicSigningKey(cfg); err == nil && key != "" {
			cfg.PubKey = key
			log.Println("Loaded Ed25519 control-plane public key for signed OTA verification")
		}
	}

	registerDevice(cfg, profile)

	// Start systemd watchdog keepalive ticker when requested by unit file.
	if interval := notifier.WatchdogInterval(); interval > 0 {
		go func() {
			t := time.NewTicker(interval)
			defer t.Stop()
			for range t.C {
				_ = notifier.Watchdog(fmt.Sprintf("device=%s status=active", cfg.DeviceID))
			}
		}()
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)

	// Run initial cycle immediately and drive pull-based sync with exponential backoff + jitter on outage.
	consecFailures := 0
	if runSyncCycle(&cfg, profile, cgCfg, st, slots, wd, rm) {
		consecFailures = 0
	} else {
		consecFailures = 1
	}

	timer := time.NewTimer(nextSyncBackoff(cfg.SyncInterval, consecFailures))
	defer timer.Stop()

	for {
		select {
		case <-timer.C:
			if runSyncCycle(&cfg, profile, cgCfg, st, slots, wd, rm) {
				consecFailures = 0
			} else {
				consecFailures++
			}
			timer.Reset(nextSyncBackoff(cfg.SyncInterval, consecFailures))
		case sig := <-sigCh:
			log.Printf("Received %v, flushing WAL state and shutting down...", sig)
			_ = notifier.Stopping()
			_ = srv.Close()
			return
		}
	}
}

func runSyncCycle(cfg *AgentConfig, profile SiliconProfile, cgCfg CgroupConfig, st *Store, slots *SlotManager, wd *DriftWatchdog, rm *RuntimeManager) bool {
	hw := SampleHardwareHealth(cgCfg)
	dec := wd.Evaluate(hw)

	if dec.ShouldRollback && rm.activeModel != "" {
		rm.TriggerDeterministicRollback(rm.activeModel, dec.Reason, dec.KLScore)
	}

	now := time.Now().UTC()
	payload := map[string]interface{}{
		"device_id":        cfg.DeviceID,
		"hw_class":         profile.HWClass,
		"arch":             profile.Arch,
		"preferred_format": profile.PreferredFormat,
		"drift_score":      dec.KLScore,
		"status":           dec.Status,
		"cpu_pct":          hw.CPUUsedPct,
		"mem_used_pct":     hw.MemUsedPct,
		"ram_mb":           hw.MemUsedMB,
		"temp_c":           hw.TempPeakC,
		"latency_ms":       dec.P50LatencyMs,
		"p50_latency_ms":   dec.P50LatencyMs,
		"p95_latency_ms":   dec.P95LatencyMs,
		"p99_latency_ms":   dec.P99LatencyMs,
		"fps":              dec.FPS,
		"uptime_s":         int(time.Since(startTime).Seconds()),
		"model_name":       rm.activeModel,
		"model_tag":        rm.activeTag,
		"active_slot":      rm.activeSlot,
		"agent_version":    AgentVersion,
		"event_ts":         float64(now.UnixNano()) / 1e9,
		"event_iso":        now.Format(time.RFC3339),
	}

	if err := pushHeartbeat(cfg, payload, profile, slots, rm); err != nil {
		_ = st.QueueEvent("heartbeat", payload)
		log.Printf("Control plane sync offline (queued in SQLite WAL): %v", err)
		return false
	}

	// Pull pending manifest deltas via /v1/sync as secondary safety net.
	_ = pullSyncManifest(cfg, profile, slots, rm)

	flushOfflineBuffer(cfg, st)
	flushIncidents(cfg, st)
	if IsUnmeteredNetwork("/sys/class/net") {
		flushHardExamples(cfg, st)
	} else {
		log.Println("[ACTIVE-LEARNING] Metered/cellular link detected; retaining raw hard examples in 500MB WAL buffer until unmetered Wi-Fi/Ethernet")
	}
	return true
}

// IsUnmeteredNetwork determines whether the board is on unmetered Wi-Fi/Ethernet vs metered cellular.
func IsUnmeteredNetwork(sysNetDir string) bool {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("MLOPS_METERED"))) {
	case "1", "true", "yes":
		return false
	case "0", "false", "no":
		return true
	}
	if _, err := os.Stat("/run/mlops/metered"); err == nil {
		return false
	}
	entries, err := os.ReadDir(sysNetDir)
	if err != nil {
		return true
	}
	hasCellularUp := false
	hasUnmeteredUp := false
	for _, entry := range entries {
		name := entry.Name()
		stateRaw, err := os.ReadFile(filepath.Join(sysNetDir, name, "operstate"))
		if err != nil {
			continue
		}
		if strings.TrimSpace(string(stateRaw)) != "up" {
			continue
		}
		if strings.HasPrefix(name, "wwan") || strings.HasPrefix(name, "ppp") || strings.HasPrefix(name, "usb") {
			hasCellularUp = true
		} else if strings.HasPrefix(name, "wlan") || strings.HasPrefix(name, "wl") || strings.HasPrefix(name, "eth") || strings.HasPrefix(name, "en") {
			hasUnmeteredUp = true
		}
	}
	if hasUnmeteredUp {
		return true
	}
	return !hasCellularUp
}

func fetchPublicSigningKey(cfg AgentConfig) (string, error) {
	client := newControlPlaneClient(cfg, 8*time.Second)
	req, _ := http.NewRequest("GET", fmt.Sprintf("%s/keys/public", cfg.APIURL), nil)
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return "", fmt.Errorf("public key HTTP %d", resp.StatusCode)
	}
	var res struct {
		PublicKey string `json:"public_key_ed25519"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		return "", err
	}
	return res.PublicKey, nil
}

func registerDevice(cfg AgentConfig, profile SiliconProfile) {
	body, _ := json.Marshal(map[string]interface{}{
		"device_id":        cfg.DeviceID,
		"name":             cfg.DeviceID,
		"hw_class":         profile.HWClass,
		"arch":             profile.Arch,
		"os":               profile.OS,
		"preferred_format": profile.PreferredFormat,
		"agent_version":    AgentVersion,
		"metadata": map[string]interface{}{
			"board":            profile.BoardModel,
			"accelerators":     profile.Accelerators,
			"preferred_format": profile.PreferredFormat,
			"gguf":             profile.SupportsGGUF,
			"lora_swap":        profile.SupportsLoRASwap,
		},
	})
	req, _ := http.NewRequest("POST", fmt.Sprintf("%s/agent/register", cfg.APIURL), bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	req.Header.Set("Content-Type", "application/json")
	client := newControlPlaneClient(cfg, 8*time.Second)
	resp, err := client.Do(req)
	if err == nil {
		resp.Body.Close()
	}
}

func pullSyncManifest(cfg *AgentConfig, profile SiliconProfile, slots *SlotManager, rm *RuntimeManager) error {
	req, _ := http.NewRequest("GET", fmt.Sprintf("%s/sync?device_id=%s", cfg.APIURL, cfg.DeviceID), nil)
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	client := newControlPlaneClient(*cfg, 8*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil
	}
	var syncRes struct {
		Deployment *ArtifactManifest `json:"deployment"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&syncRes); err != nil || syncRes.Deployment == nil {
		return nil
	}
	dep := syncRes.Deployment
	if dep.ModelName == "" || dep.Tag == "" {
		return nil
	}
	if dep.ModelName == rm.activeModel && dep.Tag == rm.activeTag {
		return nil
	}
	if dep.ModelName == rm.quarantinedModel && dep.Tag == rm.quarantinedTag {
		return nil
	}
	log.Printf("[SYNC] Pulling deployment %s:%s via /v1/sync...", dep.ModelName, dep.Tag)
	return reconcileDeployment(cfg, *dep, profile, slots, rm)
}

func pushHeartbeat(cfg *AgentConfig, payload map[string]interface{}, profile SiliconProfile, slots *SlotManager, rm *RuntimeManager) error {
	data, _ := json.Marshal(payload)
	req, _ := http.NewRequest("POST", fmt.Sprintf("%s/devices/%s/heartbeat", cfg.APIURL, cfg.DeviceID), bytes.NewBuffer(data))
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	req.Header.Set("Content-Type", "application/json")

	client := newControlPlaneClient(*cfg, 10*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("API %d: %s", resp.StatusCode, string(b))
	}

	var result struct {
		Deployment *ArtifactManifest `json:"deployment"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil || result.Deployment == nil {
		return nil
	}

	dep := result.Deployment
	if dep.ModelName == "" || dep.Tag == "" {
		return nil
	}
	if dep.ModelName == rm.activeModel && dep.Tag == rm.activeTag {
		return nil
	}
	if dep.ModelName == rm.quarantinedModel && dep.Tag == rm.quarantinedTag {
		log.Printf("[OTA] Skipping quarantined rollout %s:%s (rolled back by local watchdog)", dep.ModelName, dep.Tag)
		return nil
	}

	log.Printf("[OTA] Reconciling deployment %s:%s (format=%s)...", dep.ModelName, dep.Tag, dep.Format)
	if err := reconcileDeployment(cfg, *dep, profile, slots, rm); err != nil {
		log.Printf("[OTA] Artifact rollout rejected: %v", err)
	}
	return nil
}

func reconcileDeployment(cfg *AgentConfig, manifest ArtifactManifest, profile SiliconProfile, slots *SlotManager, rm *RuntimeManager) error {
	if manifest.Variant == "" {
		manifest.Variant = "all"
	}
	dlURL := fmt.Sprintf("%s/models/%s/%s/download?variant=%s", cfg.APIURL, manifest.ModelName, manifest.Tag, manifest.Variant)
	if rm.activeTag != "" && rm.activeModel == manifest.ModelName {
		dlURL += "&from_tag=" + rm.activeTag
	}

	req, _ := http.NewRequest("GET", dlURL, nil)
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	client := newControlPlaneClient(*cfg, 120*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		return fmt.Errorf("download failed HTTP %d", resp.StatusCode)
	}
	payload, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}

	// Read cryptographic headers supplied by control plane, NEVER blindly trust unpinned public key from download headers.
	if hSig := resp.Header.Get("X-MLOps-Signature-Ed25519"); hSig != "" {
		manifest.Signature = hSig
	}
	if hSHA := resp.Header.Get("X-MLOps-SHA256"); hSHA != "" {
		manifest.SHA256 = hSHA
	}
	if hSize := resp.Header.Get("X-MLOps-Size-Bytes"); hSize != "" {
		_, _ = fmt.Sscanf(hSize, "%d", &manifest.SizeBytes)
	}
	if strings.TrimSpace(cfg.PubKey) == "" && os.Getenv("MLOPS_ALLOW_UNSIGNED_OTA") != "true" {
		return fmt.Errorf("refusing unverified OTA rollout %s:%s: no pinned Ed25519 public key configured", manifest.ModelName, manifest.Tag)
	}

	var targetBytes []byte
	isPatch := resp.Header.Get("X-MLOps-Is-Delta") == "true" || strings.HasPrefix(string(payload), bsdiffMagic) || IsZstdFrame(payload)
	if isPatch {
		curPath := slots.ActiveBinaryPath(manifest.ModelName)
		if curPath == "" {
			return fmt.Errorf("delta patch received without base slot binary for %s", manifest.ModelName)
		}
		tmpOut := curPath + ".patched.tmp"
		defer os.Remove(tmpOut)
		targetBytes, err = ApplyDeltaAuto(curPath, payload, tmpOut)
		if err != nil {
			return fmt.Errorf("delta reconstruction failed: %w", err)
		}
		log.Printf("[OTA] Applied binary delta patch (%s -> %s)", FormatSizeHuman(int64(len(payload))), FormatSizeHuman(int64(len(targetBytes))))
	} else {
		targetBytes = payload
	}

	// LoRA adapter hot-swap keeps base GGUF weights intact.
	if strings.EqualFold(manifest.Format, "lora") && rm.activeModel != "" {
		loraPath, err := slots.StageLoraAdapter(manifest, targetBytes, cfg.PubKey)
		if err != nil {
			return err
		}
		rm.activeTag = manifest.Tag
		basePath := slots.ActiveBinaryPath(manifest.ModelName)
		_ = rm.LaunchRunner(cfg.RunnerBin, basePath, loraPath)
		log.Printf("[SLM] Hot-swapped LoRA adapter %s:%s -> %s", manifest.ModelName, manifest.Tag, loraPath)
		return nil
	}

	m, err := slots.StageAndActivate(manifest, targetBytes, cfg.PubKey)
	if err != nil {
		return err
	}
	rm.activeModel = m.ModelName
	rm.activeTag = m.ActiveTag
	rm.activeSlot = m.ActiveSlot
	rm.quarantinedModel = ""
	rm.quarantinedTag = ""
	if lerr := rm.LaunchRunner(cfg.RunnerBin, slots.ActiveBinaryPath(m.ModelName), m.ActiveLoraPath); lerr != nil {
		log.Printf("[RUNTIME] Runner launch failed for %s:%s: %v", m.ModelName, m.ActiveTag, lerr)
	}
	log.Printf("[OTA] Activated %s:%s cleanly in Slot %s (verified Ed25519 + SHA-256)", m.ModelName, m.ActiveTag, m.ActiveSlot)
	return nil
}

func flushOfflineBuffer(cfg *AgentConfig, st *Store) {
	events, err := st.PendingEvents()
	if err != nil || len(events) == 0 {
		return
	}
	client := newControlPlaneClient(*cfg, 5*time.Second)
	for _, e := range events {
		var p map[string]interface{}
		if err := json.Unmarshal([]byte(e.Payload), &p); err != nil {
			_ = st.DeleteEvent(e.ID)
			continue
		}
		b, _ := json.Marshal(p)
		req, _ := http.NewRequest("POST", fmt.Sprintf("%s/devices/%s/heartbeat", cfg.APIURL, cfg.DeviceID), bytes.NewBuffer(b))
		req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
		req.Header.Set("Content-Type", "application/json")
		resp, err := client.Do(req)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode < 300 {
				_ = st.DeleteEvent(e.ID)
			}
		}
	}
}

func flushIncidents(cfg *AgentConfig, st *Store) {
	list, err := st.PendingIncidents()
	if err != nil {
		return
	}
	client := newControlPlaneClient(*cfg, 5*time.Second)
	for _, inc := range list {
		b, _ := json.Marshal(inc)
		req, _ := http.NewRequest("POST", fmt.Sprintf("%s/copilot/incidents", cfg.APIURL), bytes.NewBuffer(b))
		req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
		req.Header.Set("Content-Type", "application/json")
		resp, err := client.Do(req)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode < 300 {
				_ = st.MarkIncidentUploaded(inc.ID)
			}
		}
	}
}

func flushHardExamples(cfg *AgentConfig, st *Store) {
	list, err := st.PendingHardExamples(15)
	if err != nil {
		return
	}
	client := newControlPlaneClient(*cfg, 5*time.Second)
	for _, sample := range list {
		b, _ := json.Marshal(sample)
		req, _ := http.NewRequest("POST", fmt.Sprintf("%s/active-learning/samples", cfg.APIURL), bytes.NewBuffer(b))
		req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
		req.Header.Set("Content-Type", "application/json")
		resp, err := client.Do(req)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode < 300 {
				_ = st.MarkHardExampleUploaded(sample.ID)
			}
		}
	}
}
