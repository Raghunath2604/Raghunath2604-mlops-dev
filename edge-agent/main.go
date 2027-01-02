package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/binary"
	"encoding/hex"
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
var AgentVersion = "0.8.1"

var startTime = time.Now()
var activeSwarmServer *SwarmLANServer
var activeFlightRecorder *FlightRecorder
var activeFinOpsMeter *FinOpsMeter
var activeRAMVault *RAMModelVault
var activeRescueAudit *RescueAuditLog

type AgentConfig struct {
	APIKey           string
	APIURL           string
	DeviceID         string
	DeviceName       string
	StateDir         string
	LocalAddr        string
	PubKey           string
	RunnerBin        string
	PreferredRuntime string
	AutoRunner       bool
	RunnerPort       int
	SyncInterval     time.Duration
	MTLSCert         string
	MTLSKey          string
	MTLSCA           string
}

func agentEnvCandidates() []string {
	var paths []string
	if custom := strings.TrimSpace(os.Getenv("MLOPS_AGENT_ENV")); custom != "" {
		paths = append(paths, custom)
	}
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		paths = append(paths, filepath.Join(home, ".mlops", "agent.env"))
	}
	if localApp := strings.TrimSpace(os.Getenv("LOCALAPPDATA")); localApp != "" {
		paths = append(paths, filepath.Join(localApp, "mlops", "agent.env"))
	}
	paths = append(paths, "/etc/mlops/agent.env")
	return paths
}

// loadAgentEnvFile loads unset configuration variables from agent.env (written by install.sh / install.ps1)
// so manual launches in non-systemd environments work seamlessly without manual env exports.
func loadAgentEnvFile() {
	for _, p := range agentEnvCandidates() {
		raw, err := os.ReadFile(p)
		if err != nil {
			continue
		}
		for _, line := range strings.Split(string(raw), "\n") {
			s := strings.TrimSpace(line)
			if s == "" || strings.HasPrefix(s, "#") || !strings.Contains(s, "=") {
				continue
			}
			idx := strings.Index(s, "=")
			k := strings.TrimSpace(s[:idx])
			v := strings.TrimSpace(s[idx+1:])
			v = strings.Trim(v, `"'`)
			if k == "" || v == "" {
				continue
			}
			if _, exists := os.LookupEnv(k); !exists {
				_ = os.Setenv(k, v)
			}
		}
		return
	}
}

func loadConfig() AgentConfig {
	loadAgentEnvFile()
	apiURL := strings.TrimRight(getEnvOr("MLOPS_API_URL", "https://mlopsde.me/v1"), "/")
	stateDir := getEnvOr("MLOPS_STATE_DIR", defaultStateDir())
	syncSec := 30
	if rawSec := strings.TrimSpace(os.Getenv("MLOPS_SYNC_INTERVAL")); rawSec != "" {
		if parsed, err := strconv.Atoi(rawSec); err == nil && parsed >= 5 {
			syncSec = parsed
		}
	}
	devID := resolveDeviceID(stateDir)
	devName := strings.TrimSpace(os.Getenv("MLOPS_DEVICE_NAME"))
	if devName == "" {
		devName = devID
	}
	autoRunner := true
	switch strings.ToLower(strings.TrimSpace(os.Getenv("MLOPS_ENABLE_AUTO_RUNNER"))) {
	case "0", "false", "no", "off":
		autoRunner = false
	}
	runnerPort := 0
	if rpRaw := strings.TrimSpace(os.Getenv("MLOPS_RUNNER_PORT")); rpRaw != "" {
		if rp, err := strconv.Atoi(rpRaw); err == nil && rp > 0 {
			runnerPort = rp
		}
	}
	return AgentConfig{
		APIKey:           strings.TrimSpace(os.Getenv("MLOPS_API_KEY")),
		APIURL:           apiURL,
		DeviceID:         devID,
		DeviceName:       devName,
		StateDir:         stateDir,
		LocalAddr:        getEnvOr("MLOPS_LOCAL_ADDR", "127.0.0.1:9109"),
		PubKey:           strings.TrimSpace(os.Getenv("MLOPS_ED25519_PUBKEY")),
		RunnerBin:        strings.TrimSpace(os.Getenv("MLOPS_RUNNER_BIN")),
		PreferredRuntime: strings.TrimSpace(os.Getenv("MLOPS_PREFERRED_RUNTIME")),
		AutoRunner:       autoRunner,
		RunnerPort:       runnerPort,
		SyncInterval:     time.Duration(syncSec) * time.Second,
		MTLSCert:         strings.TrimSpace(os.Getenv("MLOPS_MTLS_CERT")),
		MTLSKey:          strings.TrimSpace(os.Getenv("MLOPS_MTLS_KEY")),
		MTLSCA:           strings.TrimSpace(os.Getenv("MLOPS_MTLS_CA")),
	}
}

type agentUARoundTripper struct {
	base http.RoundTripper
}

func (rt *agentUARoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	clone := req.Clone(req.Context())
	if clone.Header.Get("User-Agent") == "" {
		clone.Header.Set("User-Agent", "mlops-agent/"+AgentVersion)
	}
	if clone.Header.Get("Accept") == "" {
		clone.Header.Set("Accept", "application/json, application/octet-stream, */*")
	}
	base := rt.base
	if base == nil {
		base = http.DefaultTransport
	}
	return base.RoundTrip(clone)
}

// controlPlaneTLSConfig enforces TLS 1.3 by default (with explicit MLOPS_TLS_MIN_VERSION=1.2
// opt-in only for legacy corporate proxies) and attaches optional mTLS client certs & root CA.
func controlPlaneTLSConfig(cfg AgentConfig, minVerEnv string) *tls.Config {
	minVer := uint16(tls.VersionTLS13)
	if strings.TrimSpace(minVerEnv) == "1.2" {
		minVer = tls.VersionTLS12
	}
	tlsCfg := &tls.Config{MinVersion: minVer}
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
	return tlsCfg
}

// newControlPlaneClient returns an HTTP client enforcing TLS 1.3 by default with optional mTLS
// client certificates and custom control-plane root CA when MLOPS_MTLS_* vars are set.
func newControlPlaneClient(cfg AgentConfig, timeout time.Duration) *http.Client {
	tlsCfg := controlPlaneTLSConfig(cfg, os.Getenv("MLOPS_TLS_MIN_VERSION"))
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.TLSClientConfig = tlsCfg
	return &http.Client{
		Timeout:   timeout,
		Transport: &agentUARoundTripper{base: tr},
	}
}

// nextSyncBackoff applies +/-18% randomized jitter on normal 30s polling to prevent
// thundering-herd spikes after simultaneous fleet reboots, and exponential backoff (+/-20% jitter)
// capped at 5 minutes during control-plane outages.
func nextSyncBackoff(base time.Duration, failures int) time.Duration {
	if base <= 0 {
		base = 30 * time.Second
	}
	if failures <= 0 {
		jitterRange := float64(base) * 0.18
		jitter := time.Duration((rand.Float64()*2 - 1) * jitterRange)
		return base + jitter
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
	doDoctor := flag.Bool("doctor", false, "Diagnose hardware accelerators, permissions, TLS, and clean stale state")
	applyBundle := flag.String("apply-bundle", "", "Verify and apply an offline air-gapped USB/LAN bundle (.mlops, .tar, or directory)")
	usbSync := flag.String("usb-sync", "", "Scan a removable USB mount for *.mlops/*.tar bundles, apply atomically, and write signed audit receipts back to USB")
	listReplays := flag.Bool("list-replays", false, "List saved Time-Travel Incident Replay bundles (MuJoCo Live Twin links) and exit")
	complianceRep := flag.Bool("compliance-report", false, "Print tamper-evident zero-trust & TPM 2.0 posture report JSON and exit")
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
	if *doDoctor {
		out := RunHardwareDoctor(cfg, profile)
		b, _ := json.MarshalIndent(out, "", "  ")
		fmt.Println(string(b))
		return
	}
	if *applyBundle != "" {
		smgr, serr := NewSlotManager(cfg.StateDir)
		if serr != nil {
			log.Fatalf("Failed to initialize slot manager: %v", serr)
		}
		hookSec := 30
		if raw := strings.TrimSpace(os.Getenv("MLOPS_HEALTH_HOOK_TIMEOUT_S")); raw != "" {
			if parsed, perr := strconv.Atoi(raw); perr == nil && parsed > 0 {
				hookSec = parsed
			}
		}
		sm, aerr := ApplyAirgapBundle(*applyBundle, smgr, cfg.PubKey, os.Getenv("MLOPS_HEALTH_HOOK"), time.Duration(hookSec)*time.Second)
		if aerr != nil {
			log.Fatalf("Airgap bundle rejected: %v", aerr)
		}
		b, _ := json.MarshalIndent(sm, "", "  ")
		fmt.Println(string(b))
		return
	}
	if *usbSync != "" {
		smgr, serr := NewSlotManager(cfg.StateDir)
		if serr != nil {
			log.Fatalf("Failed to initialize slot manager: %v", serr)
		}
		hookSec := 30
		if raw := strings.TrimSpace(os.Getenv("MLOPS_HEALTH_HOOK_TIMEOUT_S")); raw != "" {
			if parsed, perr := strconv.Atoi(raw); perr == nil && parsed > 0 {
				hookSec = parsed
			}
		}
		var devPriv ed25519.PrivateKey
		if rawPriv := strings.TrimSpace(os.Getenv("MLOPS_DEVICE_ED25519_PRIVKEY")); rawPriv != "" {
			if pk, perr := ParseEd25519PrivateKey(rawPriv); perr == nil {
				devPriv = pk
			} else {
				log.Printf("Warning: ignoring invalid MLOPS_DEVICE_ED25519_PRIVKEY: %v", perr)
			}
		}
		receipts, uerr := SyncUSBMount(*usbSync, cfg.StateDir, cfg.DeviceID, cfg.PubKey, devPriv, smgr, profile, os.Getenv("MLOPS_HEALTH_HOOK"), time.Duration(hookSec)*time.Second)
		if uerr != nil {
			log.Fatalf("USB sneakernet sync error: %v", uerr)
		}
		b, _ := json.MarshalIndent(receipts, "", "  ")
		fmt.Println(string(b))
		return
	}
	if *listReplays {
		bundles, rerr := ListReplayBundles(cfg.StateDir)
		if rerr != nil {
			log.Fatalf("Failed listing replay bundles: %v", rerr)
		}
		b, _ := json.MarshalIndent(bundles, "", "  ")
		fmt.Println(string(b))
		return
	}
	if *complianceRep {
		out := BuildCompliancePosture(cfg, profile)
		b, _ := json.MarshalIndent(out, "", "  ")
		fmt.Println(string(b))
		return
	}
	log.Printf("Starting mlopsde.me Edge Agent v%s hw=%s arch=%s format=%s gguf=%v lora=%v",
		AgentVersion, profile.HWClass, profile.Arch, profile.PreferredFormat, profile.SupportsGGUF, profile.SupportsLoRASwap)

	if strings.EqualFold(os.Getenv("MLOPS_LAN_SWARM_ENABLED"), "true") {
		maxMB := int64(getEnvInt("MLOPS_LAN_CACHE_MAX_MB", int(defaultSwarmMaxMB)))
		if sw, serr := NewSwarmLANServer(cfg.StateDir, cfg.DeviceID, os.Getenv("MLOPS_LAN_SWARM_PSK"), maxMB); serr == nil {
			if addr, lerr := sw.Start(os.Getenv("MLOPS_LAN_SWARM_LISTEN")); lerr == nil {
				activeSwarmServer = sw
				defer sw.Stop()
				udpCtx, udpCancel := context.WithCancel(context.Background())
				defer udpCancel()
				httpPort := 8473
				if idx := strings.LastIndex(addr, ":"); idx >= 0 {
					if p, perr := strconv.Atoi(addr[idx+1:]); perr == nil && p > 0 {
						httpPort = p
					}
				}
				if uerr := sw.StartUDPBeaconLoop(udpCtx, os.Getenv("MLOPS_LAN_SWARM_UDP_ADDR"), httpPort, 10*time.Second); uerr != nil {
					log.Printf("[SWARM] UDP auto-discovery unavailable (HTTP cache still active): %v", uerr)
				}
				log.Printf("[SWARM] Local LAN peer cache listening on %s (device_id=%s)", addr, cfg.DeviceID)
			} else {
				log.Printf("[SWARM] LAN peer cache bind failed: %v", lerr)
			}
		} else {
			log.Printf("[SWARM] LAN peer cache init failed: %v", serr)
		}
	}

	cgCfg := DefaultCgroupConfig()
	if err := EnsureCgroupV2(cgCfg); err != nil {
		log.Printf("cgroups v2 init info (non-root/host fallback): %v", err)
	}

	st, err := OpenStore(cfg.StateDir)
	if err != nil {
		log.Fatalf("Failed to initialize SQLite WAL store: %v", err)
	}
	defer st.Close()

	activeFlightRecorder = NewFlightRecorder(cfg.DeviceID, cfg.StateDir, st)
	defer activeFlightRecorder.Flush()
	if fm, ferr := OpenFinOpsMeter(cfg.StateDir, DefaultFinOpsConfig()); ferr == nil {
		activeFinOpsMeter = fm
	}
	if al, aerr := OpenRescueAuditLog(cfg.StateDir); aerr == nil {
		activeRescueAudit = al
	}
	if strings.EqualFold(os.Getenv("MLOPS_REQUIRE_TMPFS_VAULT"), "true") || strings.TrimSpace(os.Getenv("MLOPS_RAM_VAULT_DIR")) != "" {
		rv, rerr := OpenRAMModelVault(os.Getenv("MLOPS_RAM_VAULT_DIR"), strings.EqualFold(os.Getenv("MLOPS_REQUIRE_TMPFS_VAULT"), "true"))
		if rerr != nil {
			log.Fatalf("Failed initializing volatile RAM vault: %v", rerr)
		}
		activeRAMVault = rv
		defer activeRAMVault.Close()
		log.Printf("[VAULT] Volatile RAM model vault active at %s (tmpfs=%v fs=%s)", rv.dir, rv.tmpfsBacked, rv.fsType)
	}

	slots, err := NewSlotManager(cfg.StateDir)
	if err != nil {
		log.Fatalf("Failed to initialize A/B slot manager: %v", err)
	}
	slots.WarmupCheck = func(modelName, tag, binPath string) error {
		info, serr := os.Stat(binPath)
		if serr != nil || info.Size() == 0 {
			return fmt.Errorf("staged artifact empty or unreadable: %v", serr)
		}
		lower := strings.ToLower(binPath)
		head := make([]byte, 8)
		n := 0
		if f, ferr := os.Open(binPath); ferr == nil {
			n, _ = io.ReadFull(f, head)
			_ = f.Close()
		}
		// Reject raw Python pickle streams disguised as model binaries (proto 2-5 start with 0x80 0x02..0x05).
		if n >= 2 && head[0] == 0x80 && head[1] >= 2 && head[1] <= 5 {
			return fmt.Errorf("refusing pickle-serialized payload disguised as %s:%s", modelName, tag)
		}
		if strings.HasSuffix(lower, ".gguf") && n >= 4 && string(head[:4]) != "GGUF" {
			return fmt.Errorf("invalid GGUF header magic in %s:%s", modelName, tag)
		}
		if strings.HasSuffix(lower, ".safetensors") {
			if n < 8 {
				return fmt.Errorf("truncated SafeTensors header in %s:%s", modelName, tag)
			}
			hdrLen := binary.LittleEndian.Uint64(head[:8])
			if hdrLen == 0 || hdrLen > uint64(info.Size()-8) {
				return fmt.Errorf("invalid SafeTensors header length %d in %s:%s", hdrLen, modelName, tag)
			}
		}
		return nil
	}

	wd := NewAutoCalibratingWatchdog(DefaultDriftConfig(), 20)
	rm := NewRuntimeManager(cfg.DeviceID, cgCfg, slots, wd, st)
	rm.SetRunnerBin(cfg.RunnerBin)
	rm.SetAutoRunner(cfg.AutoRunner, cfg.RunnerPort)
	defer rm.Stop()
	if qm, qerr := st.GetState("quarantined_model"); qerr == nil && qm != "" {
		qt, _ := st.GetState("quarantined_tag")
		rm.SetQuarantine(qm, qt)
		log.Printf("[BOOT] Restored quarantine gate for rolled-back release %s:%s", qm, qt)
	}
	var bootBin, bootModel, bootTag, bootSlot, bootFmt, bootLora string
	for _, bm := range slots.ScanBootState() {
		binPath := slots.ActiveRuntimePath(bm.ModelName)
		if binPath == "" {
			continue
		}
		bootBin = binPath
		bootModel = bm.ModelName
		bootTag = bm.ActiveTag
		bootSlot = bm.ActiveSlot
		bootFmt = bm.ActiveFormat
		bootLora = bm.ActiveLoraPath
	}
	if bootModel != "" && bootBin != "" {
		rm.mu.Lock()
		rm.activeModel = bootModel
		rm.activeTag = bootTag
		rm.activeSlot = bootSlot
		rm.activeFormat = bootFmt
		rm.loraPath = bootLora
		rm.mu.Unlock()
		log.Printf("[BOOT] Restoring persisted model %s:%s from Slot %s (%s)", bootModel, bootTag, bootSlot, bootBin)
		if lerr := rm.LaunchRunner(cfg.RunnerBin, bootBin, bootLora); lerr != nil {
			log.Printf("[BOOT] Runner launch warn for %s: %v", bootModel, lerr)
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

	// Fetch Ed25519 control-plane signing key if not injected via env, persisting offline fallback in SQLite.
	if cfg.PubKey == "" {
		if key, err := fetchPublicSigningKey(cfg); err == nil && key != "" {
			cfg.PubKey = key
			_ = st.SetState("ed25519_pubkey", key)
			log.Println("Loaded Ed25519 control-plane public key for signed OTA verification")
		} else if cachedKey, kerr := st.GetState("ed25519_pubkey"); kerr == nil && cachedKey != "" {
			cfg.PubKey = cachedKey
			log.Println("Loaded cached offline Ed25519 control-plane public key from SQLite kv_state")
		} else {
			log.Printf("Warning: could not fetch Ed25519 public key (%v) — OTA verification will hold pending key fetch", err)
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
			log.Printf("Received %v, flushing WAL state and draining local HTTP server...", sig)
			_ = notifier.Stopping()
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			_ = srv.Shutdown(ctx)
			cancel()
			return
		}
	}
}

func runSyncCycle(cfg *AgentConfig, profile SiliconProfile, cgCfg CgroupConfig, st *Store, slots *SlotManager, wd *DriftWatchdog, rm *RuntimeManager) bool {
	hw := SampleHardwareHealth(cgCfg)
	rm.RemediateHardwarePressure(hw)
	dec := wd.Evaluate(hw)
	aModel, aTag, aSlot, _, qModel, qTag := rm.Snapshot()

	if dec.ShouldRollback && aModel != "" {
		prevTag := aTag
		rm.TriggerDeterministicRollback(aModel, dec.Reason, dec.KLScore)
		aModel, aTag, aSlot, _, qModel, qTag = rm.Snapshot()
		var clipPtr *FlightClip
		var modelSHA string
		if sm := slots.LoadManifest(aModel); sm != nil {
			modelSHA = sm.ActiveSHA256
		}
		if activeFlightRecorder != nil {
			c := activeFlightRecorder.TriggerRollback(aModel, prevTag, modelSHA, dec.Reason)
			clipPtr = &c
		}
		if rb, _, rerr := BuildAndSaveReplayBundle(cfg.StateDir, IncidentRecord{
			DeviceID:      cfg.DeviceID,
			ModelName:     aModel,
			FromTag:       prevTag,
			ToTag:         aTag,
			TriggerReason: dec.Reason,
			KLScore:       dec.KLScore,
			TempPeakC:     hw.TempPeakC,
			MemUsedPct:    hw.MemUsedPct,
			CreatedAt:     time.Now().UTC().Format(time.RFC3339),
		}, modelSHA, profile, clipPtr); rerr == nil {
			go func(b ReplayBundle) {
				if uerr := UploadReplayBundle(newControlPlaneClient(*cfg, 10*time.Second), cfg.APIURL, cfg.APIKey, b); uerr != nil {
					log.Printf("[REPLAY] Deferred control-plane sync (%s): %v", b.ReplayID, uerr)
				}
			}(rb)
		}
	}

	if strings.EqualFold(os.Getenv("MLOPS_ALLOW_RESCUE_SHELL"), "true") && activeRescueAudit != nil {
		rcClient := newControlPlaneClient(*cfg, 12*time.Second)
		mode := getEnvOr("MLOPS_RESCUE_MODE", "readonly")
		if handled, rerr := RunRescuePollOnce(rcClient, cfg.APIURL, cfg.APIKey, cfg.DeviceID, mode, true, activeRescueAudit); rerr != nil {
			log.Printf("[RESCUE] Poll warn: %v", rerr)
		} else if handled {
			log.Printf("[RESCUE] Executed audited rescue command (mode=%s)", mode)
		}
	}

	now := time.Now().UTC()
	payload := map[string]interface{}{
		"device_id":         cfg.DeviceID,
		"name":              cfg.DeviceName,
		"hw_class":          profile.HWClass,
		"arch":              profile.Arch,
		"preferred_format":  profile.PreferredFormat,
		"drift_score":       dec.KLScore,
		"status":            dec.Status,
		"cpu_pct":           hw.CPUUsedPct,
		"gpu_pct":           hw.GPUUsedPct,
		"mem_used_pct":      hw.MemUsedPct,
		"ram_mb":            hw.MemUsedMB,
		"temp_c":            hw.TempPeakC,
		"degraded_batch":    rm.IsRemediated(),
		"latency_ms":        dec.P50LatencyMs,
		"p50_latency_ms":    dec.P50LatencyMs,
		"p95_latency_ms":    dec.P95LatencyMs,
		"p99_latency_ms":    dec.P99LatencyMs,
		"fps":               dec.FPS,
		"uptime_s":          int(time.Since(startTime).Seconds()),
		"model_name":        aModel,
		"model_tag":         aTag,
		"active_slot":       aSlot,
		"quarantined_model": qModel,
		"quarantined_tag":   qTag,
		"agent_version":     AgentVersion,
		"event_ts":          float64(now.UnixNano()) / 1e9,
		"event_iso":         now.Format(time.RFC3339),
	}

	if qDep, _ := st.GetState("quarantined_deployment_id"); qDep != "" {
		payload["quarantined_deployment_id"] = qDep
	}
	lastManifestHash := ""
	if lastManifestHash, _ = st.GetState("manifest_hash"); lastManifestHash != "" {
		payload["manifest_hash"] = lastManifestHash
	}
	if err := pushHeartbeat(cfg, payload, profile, slots, rm, st); err != nil {
		_ = st.QueueEvent("heartbeat", payload)
		log.Printf("Control plane sync offline (queued in SQLite WAL): %v", err)
		return false
	}

	// Pull pending manifest deltas and remote drift/sync config via /v1/sync as secondary safety net.
	if err := pullSyncManifest(cfg, profile, slots, wd, rm, st); err != nil {
		_ = err
	}

	flushOfflineBuffer(cfg, st)
	flushIncidents(cfg, st)
	if IsUnmeteredNetwork("/sys/class/net") {
		flushHardExamples(cfg, st)
	} else {
		log.Println("[ACTIVE-LEARNING] Metered/cellular link detected; retaining raw hard examples in 500MB WAL buffer until unmetered Wi-Fi/Ethernet")
	}
	st.ReclaimDiskSpace()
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

// RunHardwareDoctor verifies accelerator device-node permissions, runtime tooling,
// control-plane connectivity, Ed25519 key readiness, and cleans stale staging temp files.
func RunHardwareDoctor(cfg AgentConfig, profile SiliconProfile) map[string]interface{} {
	issues := []string{}
	repaired := []string{}

	for _, devNode := range []string{"/dev/nvhost-ctrl", "/dev/hailo0", "/dev/rknpu", "/dev/apex_0", "/dev/dri/renderD128", "/dev/accel/accel0", "/dev/kfd"} {
		if _, err := os.Stat(devNode); err == nil {
			f, oerr := os.OpenFile(devNode, os.O_RDONLY, 0)
			if oerr != nil {
				issues = append(issues, fmt.Sprintf("Permission denied on %s (%v). Fix: sudo usermod -aG video,render $USER && sudo chmod 660 %s", devNode, oerr, devNode))
			} else {
				_ = f.Close()
			}
		}
	}

	cleanedTmp := 0
	if entries, err := filepath.Glob(filepath.Join(cfg.StateDir, "models", "*.patched.tmp")); err == nil {
		for _, p := range entries {
			if os.Remove(p) == nil {
				cleanedTmp++
			}
		}
	}
	if cleanedTmp > 0 {
		repaired = append(repaired, fmt.Sprintf("Removed %d stale temporary OTA patch files in %s", cleanedTmp, cfg.StateDir))
	}

	apiReachable := false
	healthURL := strings.TrimSuffix(cfg.APIURL, "/v1") + "/v1/health"
	client := newControlPlaneClient(cfg, 6*time.Second)
	if resp, err := client.Get(healthURL); err == nil {
		apiReachable = resp.StatusCode == 200
		resp.Body.Close()
	} else {
		issues = append(issues, fmt.Sprintf("Control plane %s unreachable: %v", healthURL, err))
	}

	if strings.TrimSpace(cfg.APIKey) == "" || cfg.APIKey == "demo" {
		issues = append(issues, "Using unauthenticated or sandbox API key. Export MLOPS_API_KEY from https://mlopsde.me/dashboard -> Settings.")
	}

	hwSnap := SampleHardwareHealth(DefaultCgroupConfig())
	powerState := ReadPowerState("")
	powerState.NetworkMetered = !IsUnmeteredNetwork("/sys/class/net")
	govDecision := EvaluateExecutionGovernor(hwSnap, powerState, DefaultGovernorConfig())

	replays, _ := ListReplayBundles(cfg.StateDir)
	finopsCfg := DefaultFinOpsConfig()
	var finopsSnap interface{}
	if fm, ferr := OpenFinOpsMeter(cfg.StateDir, finopsCfg); ferr == nil {
		finopsSnap = map[string]interface{}{"config": finopsCfg, "usage": fm.Snapshot(time.Now())}
	}

	return map[string]interface{}{
		"status":               "ok",
		"agent_version":        AgentVersion,
		"hw_class":             profile.HWClass,
		"arch":                 profile.Arch,
		"os":                   profile.OS,
		"preferred_format":     profile.PreferredFormat,
		"accelerators":         profile.Accelerators,
		"available_runtimes":   profile.AvailableRuntimes,
		"peripherals":          profile.Peripherals,
		"hardware_fingerprint": profile.HardwareFingerprint,
		"api_reachable":        apiReachable,
		"mtls_configured":      cfg.MTLSCert != "" && cfg.MTLSKey != "",
		"ed25519_pinned":       strings.TrimSpace(cfg.PubKey) != "",
		"power_state":          powerState,
		"execution_governor":   govDecision,
		"rescue_shell_enabled": strings.EqualFold(os.Getenv("MLOPS_ALLOW_RESCUE_SHELL"), "true"),
		"lan_swarm_enabled":    strings.EqualFold(os.Getenv("MLOPS_LAN_SWARM_ENABLED"), "true"),
		"replays_count":        len(replays),
		"finops":               finopsSnap,
		"zero_trust":           BuildCompliancePosture(cfg, profile),
		"cleaned_tmp_files":    cleanedTmp,
		"repaired":             repaired,
		"issues":               issues,
	}
}

func registerDevice(cfg AgentConfig, profile SiliconProfile) {
	devName := cfg.DeviceName
	if devName == "" {
		devName = cfg.DeviceID
	}
	body, _ := json.Marshal(map[string]interface{}{
		"device_id":            cfg.DeviceID,
		"name":                 devName,
		"hw_class":             profile.HWClass,
		"arch":                 profile.Arch,
		"os":                   profile.OS,
		"preferred_format":     profile.PreferredFormat,
		"hardware_fingerprint": profile.HardwareFingerprint,
		"agent_version":        AgentVersion,
		"metadata": map[string]interface{}{
			"board":                profile.BoardModel,
			"accelerators":         profile.Accelerators,
			"available_runtimes":   profile.AvailableRuntimes,
			"peripherals":          profile.Peripherals,
			"driver_versions":      profile.DriverVersions,
			"hardware_fingerprint": profile.HardwareFingerprint,
			"preferred_format":     profile.PreferredFormat,
			"gguf":                 profile.SupportsGGUF,
			"lora_swap":            profile.SupportsLoRASwap,
			"mtls":                 cfg.MTLSCert != "" && cfg.MTLSKey != "",
		},
	})
	req, _ := http.NewRequest("POST", fmt.Sprintf("%s/agent/register", cfg.APIURL), bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	req.Header.Set("Content-Type", "application/json")
	if profile.HardwareFingerprint != "" {
		req.Header.Set("X-Device-Fingerprint", profile.HardwareFingerprint)
	}
	client := newControlPlaneClient(cfg, 8*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Device registration deferred (offline boot OK): %v", err)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		log.Printf("Device registration warning HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
}

func postHeartbeatJSON(cfg *AgentConfig, payload map[string]interface{}) (*http.Response, error) {
	data, _ := json.Marshal(payload)
	req, _ := http.NewRequest("POST", fmt.Sprintf("%s/devices/%s/heartbeat", cfg.APIURL, cfg.DeviceID), bytes.NewBuffer(data))
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	req.Header.Set("Content-Type", "application/json")
	if evISO, ok := payload["event_iso"].(string); ok && evISO != "" {
		if ts, ok2 := payload["event_ts"].(float64); ok2 {
			req.Header.Set("Idempotency-Key", fmt.Sprintf("hb:%s:%.3f", cfg.DeviceID, ts))
		} else {
			req.Header.Set("Idempotency-Key", fmt.Sprintf("hb:%s:%s", cfg.DeviceID, evISO))
		}
	}
	if mh, ok := payload["manifest_hash"].(string); ok && mh != "" {
		req.Header.Set("If-None-Match", `"`+mh+`"`)
	}
	client := newControlPlaneClient(*cfg, 10*time.Second)
	return client.Do(req)
}

func confirmDeploymentHeartbeat(cfg *AgentConfig, profile SiliconProfile, rm *RuntimeManager) {
	aModel, aTag, aSlot, _, _, _ := rm.Snapshot()
	if aModel == "" || aTag == "" {
		return
	}
	if strings.EqualFold(os.Getenv("MLOPS_ALLOW_RESCUE_SHELL"), "true") && activeRescueAudit != nil {
		rcClient := newControlPlaneClient(*cfg, 12*time.Second)
		mode := getEnvOr("MLOPS_RESCUE_MODE", "readonly")
		if handled, rerr := RunRescuePollOnce(rcClient, cfg.APIURL, cfg.APIKey, cfg.DeviceID, mode, true, activeRescueAudit); rerr != nil {
			log.Printf("[RESCUE] Poll warn: %v", rerr)
		} else if handled {
			log.Printf("[RESCUE] Executed audited rescue command (mode=%s)", mode)
		}
	}

	now := time.Now().UTC()
	ack := map[string]interface{}{
		"device_id":     cfg.DeviceID,
		"name":          cfg.DeviceName,
		"hw_class":      profile.HWClass,
		"arch":          profile.Arch,
		"model_name":    aModel,
		"model_tag":     aTag,
		"active_slot":   aSlot,
		"agent_version": AgentVersion,
		"event_ts":      float64(now.UnixNano()) / 1e9,
		"event_iso":     now.Format(time.RFC3339),
	}
	if resp, err := postHeartbeatJSON(cfg, ack); err == nil {
		resp.Body.Close()
	}
}

func pullSyncManifest(cfg *AgentConfig, profile SiliconProfile, slots *SlotManager, wd *DriftWatchdog, rm *RuntimeManager, st *Store) error {
	aModel, aTag, _, _, _, _ := rm.Snapshot()
	syncURL := fmt.Sprintf("%s/sync?device_id=%s&model_name=%s&model_tag=%s", cfg.APIURL, cfg.DeviceID, aModel, aTag)
	if st != nil {
		if cachedHash, _ := st.GetState("manifest_hash"); cachedHash != "" {
			syncURL += "&manifest_hash=" + cachedHash
		}
	}
	req, _ := http.NewRequest("GET", syncURL, nil)
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	if st != nil {
		if cachedHash, _ := st.GetState("manifest_hash"); cachedHash != "" {
			req.Header.Set("If-None-Match", `"`+cachedHash+`"`)
		}
	}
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
		Unchanged    bool              `json:"unchanged"`
		ManifestHash string            `json:"manifest_hash"`
		Deployment   *ArtifactManifest `json:"deployment"`
		Config       struct {
			DriftWarn       float64 `json:"drift_warn"`
			DriftAlert      float64 `json:"drift_alert"`
			SyncInterval    int     `json:"sync_interval"`
			BaselineResetAt string  `json:"baseline_reset_ts"`
			ForceRollback   bool    `json:"force_rollback"`
		} `json:"config"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&syncRes); err != nil {
		return nil
	}
	if st != nil && syncRes.ManifestHash != "" {
		_ = st.SetState("manifest_hash", syncRes.ManifestHash)
	}
	if syncRes.Unchanged {
		return nil
	}
	if wd != nil {
		if syncRes.Config.DriftWarn > 0 || syncRes.Config.DriftAlert > 0 {
			wd.UpdateConfig(syncRes.Config.DriftWarn, syncRes.Config.DriftAlert)
		}
		if syncRes.Config.BaselineResetAt != "" && syncRes.Config.BaselineResetAt != wd.LastResetStamp() {
			wd.ResetBaseline(syncRes.Config.BaselineResetAt)
			log.Printf("[SYNC] Baseline reset triggered remotely (%s); recalibrating", syncRes.Config.BaselineResetAt)
		}
	}
	if syncRes.Config.SyncInterval >= 5 {
		cfg.SyncInterval = time.Duration(syncRes.Config.SyncInterval) * time.Second
	}
	dep := syncRes.Deployment
	if dep == nil || dep.ModelName == "" || dep.Tag == "" {
		return nil
	}
	if dep.ModelName == aModel && dep.Tag == aTag {
		return nil
	}
	isForceRb := syncRes.Config.ForceRollback || strings.HasPrefix(dep.ID, "dep_rb_")
	if !isForceRb && rm.IsQuarantined(dep.ModelName, dep.Tag) {
		return nil
	}
	if isForceRb {
		rm.ClearQuarantine()
	}
	log.Printf("[SYNC] Pulling deployment %s:%s via /v1/sync...", dep.ModelName, dep.Tag)
	if err := reconcileDeployment(cfg, *dep, profile, slots, rm); err != nil {
		return err
	}
	if st != nil && dep.ID != "" {
		_ = st.SetState("active_deployment_id", dep.ID)
		_ = st.SetState("quarantined_deployment_id", "")
	}
	confirmDeploymentHeartbeat(cfg, profile, rm)
	return nil
}

func pushHeartbeat(cfg *AgentConfig, payload map[string]interface{}, profile SiliconProfile, slots *SlotManager, rm *RuntimeManager, st *Store) error {
	resp, err := postHeartbeatJSON(cfg, payload)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("API %d: %s", resp.StatusCode, string(b))
	}

	var result struct {
		ManifestHash  string            `json:"manifest_hash"`
		VersionStatus string            `json:"version_status"`
		MinAgentVer   string            `json:"min_agent_version"`
		Deployment    *ArtifactManifest `json:"deployment"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil
	}
	if result.VersionStatus == "upgrade_recommended" || result.VersionStatus == "unsupported" {
		log.Printf("[VERSION] Agent v%s status=%s (control plane min supported: v%s)", AgentVersion, result.VersionStatus, result.MinAgentVer)
	}
	if st != nil && result.ManifestHash != "" {
		_ = st.SetState("manifest_hash", result.ManifestHash)
	}
	if result.Deployment == nil {
		return nil
	}

	dep := result.Deployment
	if dep.ModelName == "" || dep.Tag == "" {
		return nil
	}
	aModel, aTag, _, _, _, _ := rm.Snapshot()
	if dep.ModelName == aModel && dep.Tag == aTag {
		return nil
	}
	if rm.IsQuarantined(dep.ModelName, dep.Tag) {
		log.Printf("[OTA] Skipping quarantined rollout %s:%s (rolled back by local watchdog)", dep.ModelName, dep.Tag)
		return nil
	}

	log.Printf("[OTA] Reconciling deployment %s:%s (format=%s)...", dep.ModelName, dep.Tag, dep.Format)
	if err := reconcileDeployment(cfg, *dep, profile, slots, rm); err != nil {
		log.Printf("[OTA] Artifact rollout rejected: %v", err)
		return nil
	}
	if st != nil && dep.ID != "" {
		_ = st.SetState("active_deployment_id", dep.ID)
		_ = st.SetState("quarantined_deployment_id", "")
	}
	confirmDeploymentHeartbeat(cfg, profile, rm)
	return nil
}

func reconcileDeployment(cfg *AgentConfig, manifest ArtifactManifest, profile SiliconProfile, slots *SlotManager, rm *RuntimeManager) error {
	if manifest.Variant == "" {
		manifest.Variant = "all"
	}
	// Respect optional timezone-aware fleet maintenance window before pulling heavy artifacts.
	if mw := strings.TrimSpace(os.Getenv("MLOPS_MAINT_WINDOW")); mw != "" && !strings.HasPrefix(manifest.ID, "dep_rb_") {
		inWin, detail, merr := IsWithinMaintenanceWindow(time.Now(), mw, os.Getenv("MLOPS_MAINT_TZ"))
		if merr != nil {
			return fmt.Errorf("maintenance window config error: %w", merr)
		}
		if !inWin {
			return fmt.Errorf("deferred outside maintenance window (%s)", detail)
		}
	}
	// Thermal, battery, and CPU load execution governor (emergency rollbacks always bypass).
	if !strings.HasPrefix(manifest.ID, "dep_rb_") {
		hwSnap := SampleHardwareHealth(DefaultCgroupConfig())
		powerState := ReadPowerState("")
		powerState.NetworkMetered = !IsUnmeteredNetwork("/sys/class/net")
		if gov := EvaluateExecutionGovernor(hwSnap, powerState, DefaultGovernorConfig()); !gov.Allowed {
			return fmt.Errorf("deferred by execution governor: %s", strings.Join(gov.Reasons, ", "))
		}
	}
	// Pre-flight disk space & inode reservation (2.5x expected artifact size).
	if err := CheckDiskPreflight(cfg.StateDir, manifest.SizeBytes, defaultDiskMultiplier, defaultMinInodes); err != nil {
		return err
	}
	aModel, aTag, aSlot, _, _, _ := rm.Snapshot()
	fullURL := fmt.Sprintf("%s/models/%s/%s/download?variant=%s", cfg.APIURL, manifest.ModelName, manifest.Tag, manifest.Variant)
	dlURL := fullURL
	if aTag != "" && aModel == manifest.ModelName {
		dlURL += "&from_tag=" + aTag
	}

	dlDir := filepath.Join(cfg.StateDir, "downloads")
	downloadBytes := func(urlStr, label string) ([]byte, http.Header, error) {
		cl := newControlPlaneClient(*cfg, 120*time.Second)
		partName := safeName(manifest.ModelName+"_"+manifest.Tag+"_"+label) + ".part"
		return DownloadResumable(cl, urlStr, "Bearer "+cfg.APIKey, filepath.Join(dlDir, partName), 3)
	}

	var payload []byte
	var headers http.Header
	// Discovered LAN Swarm peers checked first (strictly SHA-256 verified before use).
	if activeSwarmServer != nil && strings.TrimSpace(manifest.SHA256) != "" {
		peers := activeSwarmServer.ActivePeers(time.Now(), swarmPeerTTL)
		lanClient := &http.Client{Timeout: 15 * time.Second}
		if swBytes, peerID, serr := TryPullFromSwarmBySHA256(lanClient, peers, manifest.SHA256); serr == nil {
			payload = swBytes
			headers = http.Header{}
			headers.Set("X-MLOps-SHA256", manifest.SHA256)
			log.Printf("[SWARM] Pulled verified %s:%s from LAN peer %s (%s)", manifest.ModelName, manifest.Tag, peerID, FormatSizeHuman(int64(len(swBytes))))
		}
	}
	// Optional static zero-trust warehouse LAN cache pull (strictly SHA-256 verified before use).
	if payload == nil && strings.TrimSpace(os.Getenv("MLOPS_LAN_CACHE_URL")) != "" && strings.TrimSpace(manifest.SHA256) != "" {
		peers := strings.Split(strings.TrimSpace(os.Getenv("MLOPS_LAN_CACHE_URL")), ",")
		lanClient := &http.Client{Timeout: 15 * time.Second}
		if lanBytes, peer, lerr := TryDownloadFromLANPeers(lanClient, peers, manifest.ModelName, manifest.Tag, manifest.SHA256); lerr == nil {
			payload = lanBytes
			headers = http.Header{}
			headers.Set("X-MLOps-SHA256", manifest.SHA256)
			log.Printf("[OTA] Pulled verified %s:%s from LAN cache %s (%s)", manifest.ModelName, manifest.Tag, peer, FormatSizeHuman(int64(len(lanBytes))))
		} else {
			log.Printf("[OTA] LAN cache miss (%v); falling back to WAN origin", lerr)
		}
	}
	if payload == nil {
		var derr error
		payload, headers, derr = downloadBytes(dlURL, "patch_or_full")
		if derr != nil {
			return derr
		}
	}

	// Read cryptographic headers supplied by control plane, NEVER blindly trust unpinned public key from download headers.
	if hSig := headers.Get("X-MLOps-Signature-Ed25519"); hSig != "" {
		manifest.Signature = hSig
	}
	if hVar := headers.Get("X-MLOps-Variant"); hVar != "" {
		manifest.Variant = hVar
	}
	if hSHA := headers.Get("X-MLOps-SHA256"); hSHA != "" {
		manifest.SHA256 = hSHA
	}
	if hSize := headers.Get("X-MLOps-Size-Bytes"); hSize != "" {
		_, _ = fmt.Sscanf(hSize, "%d", &manifest.SizeBytes)
	}
	if strings.TrimSpace(cfg.PubKey) == "" && strings.TrimSpace(os.Getenv("MLOPS_TRUSTED_KEYRING_JSON")) == "" && strings.TrimSpace(os.Getenv("MLOPS_TRUSTED_KEYRING_FILE")) == "" && os.Getenv("MLOPS_ALLOW_UNSIGNED_OTA") != "true" {
		return fmt.Errorf("refusing unverified OTA rollout %s:%s: no pinned Ed25519 public key or keyring configured", manifest.ModelName, manifest.Tag)
	}
	if strings.TrimSpace(cfg.PubKey) != "" && strings.TrimSpace(manifest.SHA256) == "" {
		return fmt.Errorf("refusing OTA rollout %s:%s: missing required SHA-256 digest header/manifest", manifest.ModelName, manifest.Tag)
	}

	// Optional anti-rollback monotonic version counter check (header X-MLOps-Version-Counter).
	if rawVer := strings.TrimSpace(headers.Get("X-MLOps-Version-Counter")); rawVer != "" {
		if verNum, verr := strconv.ParseUint(rawVer, 10, 64); verr == nil {
			vcs, oerr := OpenVersionCounterStore(cfg.StateDir)
			if oerr != nil {
				return fmt.Errorf("anti-rollback counter error: %w", oerr)
			}
			allowEmergency := strings.HasPrefix(manifest.ID, "dep_rb_")
			if cerr := vcs.CheckAndAdvance(manifest.ModelName, verNum, allowEmergency); cerr != nil {
				return cerr
			}
		}
	}

	var targetBytes []byte
	isPatch := headers.Get("X-MLOps-Is-Delta") == "true" || strings.HasPrefix(string(payload), bsdiffMagic) || IsZstdFrame(payload)
	if isPatch {
		fallbackNeeded := ""
		curPath := slots.ActiveBinaryPath(manifest.ModelName)
		if curPath == "" {
			fallbackNeeded = fmt.Sprintf("missing base slot binary for %s", manifest.ModelName)
		} else {
			tmpOut := curPath + ".patched.tmp"
			rebuilt, derr := ApplyDeltaAuto(curPath, payload, tmpOut)
			_ = os.Remove(tmpOut)
			if derr != nil {
				fallbackNeeded = derr.Error()
			} else if manifest.SHA256 != "" {
				sum := sha256.Sum256(rebuilt)
				if !strings.EqualFold(hex.EncodeToString(sum[:]), strings.TrimSpace(manifest.SHA256)) {
					fallbackNeeded = "reconstructed delta SHA-256 mismatch"
				} else {
					targetBytes = rebuilt
					log.Printf("[OTA] Applied binary delta patch (%s -> %s)", FormatSizeHuman(int64(len(payload))), FormatSizeHuman(int64(len(targetBytes))))
				}
			} else {
				targetBytes = rebuilt
				log.Printf("[OTA] Applied binary delta patch (%s -> %s)", FormatSizeHuman(int64(len(payload))), FormatSizeHuman(int64(len(targetBytes))))
			}
		}
		if fallbackNeeded != "" {
			log.Printf("[OTA] Delta fallback (%s) -> fetching full artifact for %s:%s", fallbackNeeded, manifest.ModelName, manifest.Tag)
			fullBytes, fullHeaders, ferr := downloadBytes(fullURL, "full")
			if ferr != nil {
				return fmt.Errorf("delta failed (%s) and full fallback failed: %w", fallbackNeeded, ferr)
			}
			if hSig := fullHeaders.Get("X-MLOps-Signature-Ed25519"); hSig != "" {
				manifest.Signature = hSig
			}
			if hSHA := fullHeaders.Get("X-MLOps-SHA256"); hSHA != "" {
				manifest.SHA256 = hSHA
			}
			targetBytes = fullBytes
		}
	} else {
		targetBytes = payload
	}

	// Optional keyring verification honoring emergency revoked_kids list before staging.
	krRaw := strings.TrimSpace(os.Getenv("MLOPS_TRUSTED_KEYRING_JSON"))
	if krRaw == "" {
		if krFile := strings.TrimSpace(os.Getenv("MLOPS_TRUSTED_KEYRING_FILE")); krFile != "" {
			if b, rerr := os.ReadFile(krFile); rerr == nil {
				krRaw = strings.TrimSpace(string(b))
			} else {
				return fmt.Errorf("failed reading MLOPS_TRUSTED_KEYRING_FILE: %w", rerr)
			}
		}
	}
	verifyPubKey := cfg.PubKey
	if krRaw != "" {
		var kr TrustedKeyring
		if jerr := json.Unmarshal([]byte(krRaw), &kr); jerr != nil {
			return fmt.Errorf("invalid trusted keyring JSON: %w", jerr)
		}
		kid := strings.TrimSpace(headers.Get("X-MLOps-Key-ID"))
		matchedKID, kerr := kr.VerifyWithKeyring(targetBytes, manifest, kid)
		if kerr != nil {
			return fmt.Errorf("keyring rejected %s:%s: %w", manifest.ModelName, manifest.Tag, kerr)
		}
		verifyPubKey = kr.ActiveKeys[matchedKID]
		log.Printf("[OTA] Verified %s:%s with active keyring kid=%s", manifest.ModelName, manifest.Tag, matchedKID)
	}

	// Optional AES-256-GCM model-at-rest decryption (MLOPSENC1 envelope bound to model:tag AAD).
	if IsEncryptedModel(targetBytes) {
		if verifyPubKey != "" && krRaw == "" {
			if verr := VerifyArtifactSignature(targetBytes, manifest, verifyPubKey); verr != nil {
				return fmt.Errorf("encrypted envelope signature verification failed for %s:%s: %w", manifest.ModelName, manifest.Tag, verr)
			}
		}
		rawEncKey := strings.TrimSpace(os.Getenv("MLOPS_MODEL_ENC_KEY"))
		if rawEncKey == "" {
			return fmt.Errorf("encrypted artifact %s:%s received but MLOPS_MODEL_ENC_KEY is unset", manifest.ModelName, manifest.Tag)
		}
		encKey, kerr := ParseSymmetricKey(rawEncKey)
		if kerr != nil {
			return kerr
		}
		// Zero-trust volatile RAM (tmpfs) staging when RAMModelVault is enabled: plaintext never touches SD/flash.
		if activeRAMVault != nil {
			ramPath, rerr := activeRAMVault.StageEncrypted(manifest.ModelName, manifest.Tag, targetBytes, encKey)
			if rerr != nil {
				return rerr
			}
			rm.SetActive(manifest.ModelName, manifest.Tag, "RAM", "")
			if lerr := rm.LaunchRunner(cfg.RunnerBin, ramPath, ""); lerr != nil {
				activeRAMVault.PurgeAndZeroize(ramPath)
				return fmt.Errorf("runner failed to load RAM-vaulted model %s:%s: %w", manifest.ModelName, manifest.Tag, lerr)
			}
			log.Printf("[VAULT] Decrypted & launched %s:%s strictly inside volatile RAM (%s)", manifest.ModelName, manifest.Tag, ramPath)
			return nil
		}
		dec, derr := DecryptModelAtRest(targetBytes, encKey, []byte(manifest.ModelName+":"+manifest.Tag))
		if derr != nil {
			return derr
		}
		targetBytes = dec
		// Envelope signature & GCM tag were both verified above; recompute plaintext digest for slot storage.
		decSum := sha256.Sum256(targetBytes)
		manifest.SHA256 = hex.EncodeToString(decSum[:])
		manifest.SizeBytes = int64(len(targetBytes))
		verifyPubKey = ""
	}

	// Cache verified plaintext/artifact bytes for local LAN Swarm peers (zero-trust SHA-256 keyed).
	if activeSwarmServer != nil && len(targetBytes) > 0 {
		if sha, serr := activeSwarmServer.StoreVerified(manifest.ModelName, manifest.Tag, targetBytes); serr == nil {
			log.Printf("[SWARM] Cached verified %s:%s sha256=%s for subnet peers", manifest.ModelName, manifest.Tag, sha[:12])
		}
	}

	// LoRA adapter hot-swap keeps base GGUF weights intact.
	if strings.EqualFold(manifest.Format, "lora") && aModel != "" {
		loraPath, err := slots.StageLoraAdapter(manifest, targetBytes, verifyPubKey)
		if err != nil {
			return err
		}
		rm.SetActive(aModel, manifest.Tag, aSlot, loraPath)
		basePath := slots.ActiveRuntimePath(manifest.ModelName)
		_ = rm.LaunchRunner(cfg.RunnerBin, basePath, loraPath)
		log.Printf("[SLM] Hot-swapped LoRA adapter %s:%s -> %s", manifest.ModelName, manifest.Tag, loraPath)
		return nil
	}

	m, err := slots.StageAndActivate(manifest, targetBytes, verifyPubKey)
	if err != nil {
		return err
	}
	rm.mu.Lock()
	rm.activeFormat = m.ActiveFormat
	rm.mu.Unlock()
	rm.SetActive(m.ModelName, m.ActiveTag, m.ActiveSlot, m.ActiveLoraPath)
	if lerr := rm.LaunchRunner(cfg.RunnerBin, slots.ActiveRuntimePath(m.ModelName), m.ActiveLoraPath); lerr != nil {
		log.Printf("[RUNTIME] Runner launch failed for %s:%s: %v", m.ModelName, m.ActiveTag, lerr)
	}
	if hookCmd := strings.TrimSpace(os.Getenv("MLOPS_HEALTH_HOOK")); hookCmd != "" {
		hookSec := 30
		if raw := strings.TrimSpace(os.Getenv("MLOPS_HEALTH_HOOK_TIMEOUT_S")); raw != "" {
			if parsed, perr := strconv.Atoi(raw); perr == nil && parsed > 0 {
				hookSec = parsed
			}
		}
		hookEnv := map[string]string{
			"MLOPS_MODEL_NAME":  m.ModelName,
			"MLOPS_MODEL_TAG":   m.ActiveTag,
			"MLOPS_ACTIVE_SLOT": m.ActiveSlot,
			"MLOPS_MODEL_PATH":  slots.ActiveRuntimePath(m.ModelName),
		}
		if herr := RunHealthHook(hookCmd, time.Duration(hookSec)*time.Second, hookEnv); herr != nil {
			prevTag := m.ActiveTag
			rm.TriggerDeterministicRollback(m.ModelName, "health_hook_failed", 0)
			var clipPtr *FlightClip
			if activeFlightRecorder != nil {
				c := activeFlightRecorder.TriggerRollback(m.ModelName, prevTag, m.ActiveSHA256, "health_hook_failed")
				clipPtr = &c
			}
			if rb, _, rerr := BuildAndSaveReplayBundle(cfg.StateDir, IncidentRecord{
				DeviceID:      cfg.DeviceID,
				ModelName:     m.ModelName,
				FromTag:       prevTag,
				ToTag:         m.LastGoodTag,
				TriggerReason: "health_hook_failed",
				CreatedAt:     time.Now().UTC().Format(time.RFC3339),
			}, m.ActiveSHA256, profile, clipPtr); rerr == nil {
				go func(b ReplayBundle) {
					if uerr := UploadReplayBundle(newControlPlaneClient(*cfg, 10*time.Second), cfg.APIURL, cfg.APIKey, b); uerr != nil {
						log.Printf("[REPLAY] Deferred control-plane sync (%s): %v", b.ReplayID, uerr)
					}
				}(rb)
			}
			return fmt.Errorf("post-swap health hook failed for %s:%s (rolled back): %w", m.ModelName, m.ActiveTag, herr)
		}
	}
	if lost := DiffPeripherals(profile.Peripherals, ProbeHardware(osFSReader{}).Peripherals); len(lost) > 0 {
		log.Printf("[PERIPHERAL] Warning: device nodes disappeared after %s:%s swap: %v", m.ModelName, m.ActiveTag, lost)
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
		req.Header.Set("Idempotency-Key", fmt.Sprintf("wal-ev:%s:%d", cfg.DeviceID, e.ID))
		resp, err := client.Do(req)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode < 300 {
				if activeFinOpsMeter != nil {
					activeFinOpsMeter.RecordTransfer(int64(len(b)), 0, !IsUnmeteredNetwork("/sys/class/net"), time.Now())
				}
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
		req.Header.Set("Idempotency-Key", fmt.Sprintf("inc:%s:%d", cfg.DeviceID, inc.ID))
		resp, err := client.Do(req)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode < 300 {
				if activeFinOpsMeter != nil {
					activeFinOpsMeter.RecordTransfer(int64(len(b)), 0, !IsUnmeteredNetwork("/sys/class/net"), time.Now())
				}
				_ = st.MarkIncidentUploaded(inc.ID)
			}
		}
	}
}

func uploadHardExamplePresigned(cfg *AgentConfig, sample HardExampleRecord, body []byte) (bool, error) {
	sum := sha256.Sum256(body)
	shaHex := hex.EncodeToString(sum[:])
	presignReqBody, _ := json.Marshal(map[string]interface{}{
		"device_id":    cfg.DeviceID,
		"filename":     fmt.Sprintf("%s_%s.json", cfg.DeviceID, sample.PHash),
		"content_type": "application/json",
		"size_bytes":   len(body),
	})
	client := newControlPlaneClient(*cfg, 10*time.Second)
	preReq, _ := http.NewRequest("POST", fmt.Sprintf("%s/active-learning/presign", cfg.APIURL), bytes.NewBuffer(presignReqBody))
	preReq.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	preReq.Header.Set("Content-Type", "application/json")
	preResp, err := client.Do(preReq)
	if err != nil {
		return false, err
	}
	defer preResp.Body.Close()
	if preResp.StatusCode == 503 {
		// Storage not configured: let caller fall back cleanly to inline JSON POST for small samples
		return false, nil
	}
	if preResp.StatusCode >= 300 {
		return false, fmt.Errorf("presign HTTP %d", preResp.StatusCode)
	}
	var preRes struct {
		UploadID  string            `json:"upload_id"`
		UploadURL string            `json:"upload_url"`
		Headers   map[string]string `json:"headers"`
	}
	if err := json.NewDecoder(preResp.Body).Decode(&preRes); err != nil || preRes.UploadURL == "" {
		return false, fmt.Errorf("invalid presign payload")
	}
	putClient := &http.Client{Timeout: 60 * time.Second}
	putReq, _ := http.NewRequest("PUT", preRes.UploadURL, bytes.NewReader(body))
	for k, v := range preRes.Headers {
		putReq.Header.Set(k, v)
	}
	if putReq.Header.Get("Content-Type") == "" {
		putReq.Header.Set("Content-Type", "application/json")
	}
	putResp, err := putClient.Do(putReq)
	if err != nil {
		return false, err
	}
	putResp.Body.Close()
	if putResp.StatusCode >= 300 {
		return false, fmt.Errorf("direct S3/R2 PUT HTTP %d", putResp.StatusCode)
	}
	compBody, _ := json.Marshal(map[string]interface{}{
		"upload_id":  preRes.UploadID,
		"sha256":     shaHex,
		"size_bytes": len(body),
		"model_name": sample.ModelName,
		"model_tag":  sample.ModelTag,
		"kl_score":   sample.KLScore,
		"confidence": sample.Confidence,
	})
	compReq, _ := http.NewRequest("POST", fmt.Sprintf("%s/active-learning/complete", cfg.APIURL), bytes.NewBuffer(compBody))
	compReq.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	compReq.Header.Set("Content-Type", "application/json")
	compResp, err := client.Do(compReq)
	if err != nil {
		return false, err
	}
	compResp.Body.Close()
	if compResp.StatusCode >= 300 {
		return false, fmt.Errorf("presign complete HTTP %d", compResp.StatusCode)
	}
	return true, nil
}

func flushHardExamples(cfg *AgentConfig, st *Store) {
	list, err := st.PendingHardExamples(15)
	if err != nil {
		return
	}
	usePresignEnv := strings.EqualFold(strings.TrimSpace(os.Getenv("MLOPS_USE_PRESIGNED_UPLOAD")), "true")
	isMetered := !IsUnmeteredNetwork("/sys/class/net")
	client := newControlPlaneClient(*cfg, 5*time.Second)
	for _, sample := range list {
		b, _ := json.Marshal(sample)
		if activeFinOpsMeter != nil {
			if d := activeFinOpsMeter.AllowUpload("hard_example", int64(len(b)), isMetered, time.Now()); !d.Allowed {
				log.Printf("[FINOPS] Throttled hard-example upload (%s)", d.Reason)
				return
			}
		}
		if usePresignEnv || len(b) >= 64*1024 {
			if uploaded, uerr := uploadHardExamplePresigned(cfg, sample, b); uerr == nil && uploaded {
				if activeFinOpsMeter != nil {
					activeFinOpsMeter.RecordTransfer(int64(len(b)), 0, isMetered, time.Now())
				}
				_ = st.MarkHardExampleUploaded(sample.ID)
				continue
			}
		}
		req, _ := http.NewRequest("POST", fmt.Sprintf("%s/active-learning/samples", cfg.APIURL), bytes.NewBuffer(b))
		req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Idempotency-Key", fmt.Sprintf("he:%s:%s", cfg.DeviceID, sample.PHash))
		resp, err := client.Do(req)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode < 300 {
				if activeFinOpsMeter != nil {
					activeFinOpsMeter.RecordTransfer(int64(len(b)), 0, isMetered, time.Now())
				}
				_ = st.MarkHardExampleUploaded(sample.ID)
			}
		}
	}
}
