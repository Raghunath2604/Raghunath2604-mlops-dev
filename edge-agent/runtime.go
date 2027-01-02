package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
)

// TelemetryInput represents a single inference report sent by the edge runtime over IPC/HTTP.
type TelemetryInput struct {
	FeatureBucket int     `json:"feature_bucket"`
	Confidence    float64 `json:"confidence"`
	LatencyMs     float64 `json:"latency_ms"`
	PHash         string  `json:"phash,omitempty"`
	FrameMeta     string  `json:"frame_meta,omitempty"`
	SampleB64     string  `json:"sample_b64,omitempty"`
}

// RuntimeManager supervises an optional model inference process inside cgroups v2 and serves
// a localhost HTTP interface for sub-millisecond inference metrics, health, and LoRA swaps.
type RuntimeManager struct {
	mu               sync.Mutex
	cmd              *exec.Cmd
	runnerBin        string
	activeModel      string
	activeTag        string
	activeSlot       string
	activeFormat     string
	loraPath         string
	autoRunner       bool
	runnerPort       int
	quarantinedModel string
	quarantinedTag   string
	cgConfig         CgroupConfig
	slots            *SlotManager
	watchdog         *DriftWatchdog
	store            *Store
	deviceID         string
	batchSize        int
	maxThreads       int
	pressureStreak   int
	remediated       bool
	onRollback       func(fromTag, toTag, reason string, elapsedMs float64)
}

// NewRuntimeManager binds the slot switcher, cgroups v2, watchdog, and WAL SQLite store.
func NewRuntimeManager(deviceID string, cg CgroupConfig, sm *SlotManager, wd *DriftWatchdog, st *Store) *RuntimeManager {
	return &RuntimeManager{
		deviceID:   deviceID,
		cgConfig:   cg,
		slots:      sm,
		watchdog:   wd,
		store:      st,
		batchSize:  4,
		maxThreads: 2,
	}
}

// SetRunnerBin sets the optional inference runner executable path thread-safely.
func (rm *RuntimeManager) SetRunnerBin(bin string) {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	rm.runnerBin = bin
}

// SetAutoRunner enables automatic inference runtime supervision and optional localhost HTTP runner port.
func (rm *RuntimeManager) SetAutoRunner(enabled bool, port int) {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	rm.autoRunner = enabled
	rm.runnerPort = port
}

// Stop terminates any supervised inference runner child process cleanly during shutdown.
func (rm *RuntimeManager) Stop() {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	if rm.cmd != nil && rm.cmd.Process != nil {
		_ = rm.cmd.Process.Kill()
		_, _ = rm.cmd.Process.Wait()
		rm.cmd = nil
	}
}

func (rm *RuntimeManager) shouldAutoRunLocked(runnerBin string) bool {
	return strings.TrimSpace(runnerBin) != "" || rm.autoRunner || os.Getenv("MLOPS_ENABLE_AUTO_RUNNER") == "1"
}

func (rm *RuntimeManager) activePathForLaunch(modelName string) string {
	if rm.slots == nil || modelName == "" {
		return ""
	}
	return rm.slots.ActiveRuntimePath(modelName)
}

// Snapshot returns an immutable mutex-safe copy of runtime active and quarantine state.
func (rm *RuntimeManager) Snapshot() (model, tag, slot, lora, qModel, qTag string) {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	return rm.activeModel, rm.activeTag, rm.activeSlot, rm.loraPath, rm.quarantinedModel, rm.quarantinedTag
}

// SetActive updates active slot state cleanly and clears any stale quarantine markers.
func (rm *RuntimeManager) SetActive(model, tag, slot, lora string) {
	rm.mu.Lock()
	if model != "" {
		rm.activeModel = model
	}
	if tag != "" {
		rm.activeTag = tag
	}
	if slot != "" {
		rm.activeSlot = slot
	}
	rm.loraPath = lora
	rm.quarantinedModel = ""
	rm.quarantinedTag = ""
	st := rm.store
	rm.mu.Unlock()
	if st != nil {
		_ = st.SetState("quarantined_model", "")
		_ = st.SetState("quarantined_tag", "")
	}
}

// SetQuarantine records a rolled-back candidate version in memory and durable WAL state.
func (rm *RuntimeManager) SetQuarantine(model, tag string) {
	rm.mu.Lock()
	rm.quarantinedModel = model
	rm.quarantinedTag = tag
	st := rm.store
	rm.mu.Unlock()
	if st != nil {
		_ = st.SetState("quarantined_model", model)
		_ = st.SetState("quarantined_tag", tag)
		if actDep, err := st.GetState("active_deployment_id"); err == nil && actDep != "" {
			_ = st.SetState("quarantined_deployment_id", actDep)
		}
	}
}

// IsQuarantined reports whether model:tag was locally quarantined by the watchdog.
func (rm *RuntimeManager) IsQuarantined(model, tag string) bool {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	return rm.quarantinedModel != "" && rm.quarantinedModel == model && rm.quarantinedTag == tag
}

// ClearQuarantine removes local quarantine lock after an explicit control-plane override.
func (rm *RuntimeManager) ClearQuarantine() {
	rm.mu.Lock()
	rm.quarantinedModel = ""
	rm.quarantinedTag = ""
	st := rm.store
	rm.mu.Unlock()
	if st != nil {
		_ = st.SetState("quarantined_model", "")
		_ = st.SetState("quarantined_tag", "")
	}
}

// IsRemediated reports whether thermal or memory pressure clamping is actively applied.
func (rm *RuntimeManager) IsRemediated() bool {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	return rm.remediated
}

// RemediateHardwarePressure actively mitigates high memory/thermal pressure on hardware:
// clamps batchSize/threads to 1, requests cgroups v2 memory.reclaim, restarts runner if needed,
// and triggers rollback when critical pressure persists across cycles.
func (rm *RuntimeManager) RemediateHardwarePressure(hw HardwareHealthSnapshot) {
	if !hw.DegradeBatchSize && !hw.OOMRisk && !hw.ThermalCritical && !hw.ThermalWarning {
		rm.mu.Lock()
		rm.pressureStreak = 0
		if rm.remediated {
			rm.batchSize = 4
			rm.maxThreads = 2
			rm.remediated = false
		}
		rm.mu.Unlock()
		return
	}

	rm.mu.Lock()
	prevBatch := rm.batchSize
	rm.batchSize = 1
	rm.maxThreads = 1
	rm.remediated = true
	if hw.OOMRisk || hw.ThermalCritical {
		rm.pressureStreak++
	}
	streak := rm.pressureStreak
	aModel := rm.activeModel
	runnerBin := rm.runnerBin
	loraPath := rm.loraPath
	shouldRestart := prevBatch > 1 && rm.shouldAutoRunLocked(runnerBin) && aModel != "" && rm.slots != nil
	rm.mu.Unlock()

	if rm.cgConfig.SlicePath != "" {
		_ = os.WriteFile(filepath.Join(rm.cgConfig.SlicePath, "memory.reclaim"), []byte("33554432"), 0o644)
	}

	if shouldRestart {
		if activeBin := rm.activePathForLaunch(aModel); activeBin != "" {
			log.Printf("[REMEDIATE] Hardware pressure (%s): clamping batch=1 threads=1 cleanly", hw.Reason)
			_ = rm.LaunchRunner(runnerBin, activeBin, loraPath)
		}
	}

	if streak >= 2 && aModel != "" {
		reason := hw.Reason
		if reason == "" {
			reason = "sustained_hardware_pressure"
		}
		log.Printf("[REMEDIATE] Sustained critical pressure streak=%d (%s); initiating fallback rollback", streak, reason)
		rm.TriggerDeterministicRollback(aModel, reason, 0)
		rm.mu.Lock()
		rm.pressureStreak = 0
		rm.mu.Unlock()
	}
}

// buildRunnerArgs builds multi-runtime CLI arguments supporting custom templates via MLOPS_RUNNER_ARGS
// (e.g. "--loadEngine={model}" for trtexec, or "--model {model} --lora {lora}" for llama-server/python).
func buildRunnerArgs(modelPath, loraPath string) []string {
	tpl := strings.TrimSpace(os.Getenv("MLOPS_RUNNER_ARGS"))
	if tpl == "" {
		args := []string{"--model", modelPath}
		if strings.HasSuffix(strings.ToLower(modelPath), ".gguf") && strings.TrimSpace(loraPath) != "" {
			args = append(args, "--lora", loraPath)
		}
		return args
	}
	raw := strings.Fields(tpl)
	args := make([]string, 0, len(raw))
	for i := 0; i < len(raw); i++ {
		tok := raw[i]
		if strings.Contains(tok, "{lora}") && strings.TrimSpace(loraPath) == "" {
			// Skip preceding flag such as "--lora" when no LoRA adapter is active.
			if len(args) > 0 && strings.HasPrefix(args[len(args)-1], "-") {
				args = args[:len(args)-1]
			}
			continue
		}
		tok = strings.ReplaceAll(tok, "{model}", modelPath)
		tok = strings.ReplaceAll(tok, "{lora}", loraPath)
		args = append(args, tok)
	}
	return args
}

func discoverAutoRunner(modelPath string) (string, []string) {
	return discoverAutoRunnerForFormat(modelPath, "", 0)
}

func discoverAutoRunnerForFormat(modelPath, format string, port int) (string, []string) {
	lower := strings.ToLower(modelPath)
	if !strings.Contains(filepath.Base(lower), ".") || strings.HasSuffix(lower, ".bin") {
		if ext := canonicalModelExt(format); ext != "" {
			lower = strings.TrimSuffix(lower, ".bin") + ext
		}
	}
	if strings.HasSuffix(lower, ".gguf") {
		for _, b := range []string{"llama-server", "llama-cli"} {
			if p, err := exec.LookPath(b); err == nil {
				return p, nil
			}
		}
	}
	if strings.HasSuffix(lower, ".engine") || strings.HasSuffix(lower, ".trt") {
		if p, err := exec.LookPath("trtexec"); err == nil {
			return p, nil
		}
	}
	if strings.HasSuffix(lower, ".hef") {
		if p, err := exec.LookPath("hailortcli"); err == nil {
			return p, nil
		}
	}
	if strings.HasSuffix(lower, ".onnx") || strings.HasSuffix(lower, ".tflite") ||
		strings.HasSuffix(lower, ".rknn") || strings.HasSuffix(lower, ".xml") ||
		strings.HasSuffix(lower, ".mlmodel") || strings.HasSuffix(lower, ".mlmodelc") ||
		strings.HasSuffix(lower, ".mlpackage") {
		for _, py := range []string{"python3", "python"} {
			if p, err := exec.LookPath(py); err == nil {
				prefix := []string{"-m", "mlops_dev.runtime_runner"}
				if fmtClean := strings.TrimSpace(format); fmtClean != "" {
					prefix = append(prefix, "--format", fmtClean)
				}
				if port > 0 {
					prefix = append(prefix, "--port", strconv.Itoa(port))
				}
				return p, prefix
			}
		}
	}
	return "", nil
}

// LaunchRunner starts an external or auto-discovered runtime runner (e.g. mlops_dev.runtime_runner, llama-server, trtexec)
// and pins its PID inside the cgroups v2 memory/CPU slice.
func (rm *RuntimeManager) LaunchRunner(runnerBin string, modelPath string, loraPath string) error {
	rm.mu.Lock()
	defer rm.mu.Unlock()

	if strings.TrimSpace(runnerBin) != "" {
		rm.runnerBin = runnerBin
	}
	if rm.cmd != nil && rm.cmd.Process != nil {
		_ = rm.cmd.Process.Kill()
		_, _ = rm.cmd.Process.Wait()
		rm.cmd = nil
	}

	args := buildRunnerArgs(modelPath, loraPath)
	execBin := strings.TrimSpace(runnerBin)
	if execBin == "" {
		if strings.TrimSpace(modelPath) != "" && rm.shouldAutoRunLocked(runnerBin) {
			activeFmt := rm.activeFormat
			if activeFmt == "" && rm.slots != nil && rm.activeModel != "" {
				activeFmt = rm.slots.ManifestSnapshot(rm.activeModel).ActiveFormat
			}
			autoBin, autoPrefix := discoverAutoRunnerForFormat(modelPath, activeFmt, rm.runnerPort)
			if autoBin != "" {
				execBin = autoBin
				args = append(autoPrefix, args...)
			}
		}
		if execBin == "" {
			// Passive supervision mode when inference runs as a peer application.
			return nil
		}
	}
	if strings.TrimSpace(modelPath) == "" {
		return nil
	}

	cmd := exec.Command(execBin, args...)
	batch := rm.batchSize
	if batch < 1 {
		batch = 4
	}
	threads := rm.maxThreads
	if threads < 1 {
		threads = 2
	}
	cmd.Env = append(os.Environ(),
		fmt.Sprintf("MLOPS_BATCH_SIZE=%d", batch),
		fmt.Sprintf("MLOPS_MAX_THREADS=%d", threads),
	)
	if err := cmd.Start(); err != nil {
		crashes := rm.watchdog.RecordCrash()
		log.Printf("Runtime launch failed (%v), crash streak=%d", err, crashes)
		return err
	}
	rm.cmd = cmd
	rm.loraPath = loraPath
	curModel := rm.activeModel
	if err := AttachPIDToCgroup(rm.cgConfig, cmd.Process.Pid); err != nil {
		log.Printf("cgroup PID attach note (%d): %v", cmd.Process.Pid, err)
	}

	go func(c *exec.Cmd, mdl string) {
		err := c.Wait()
		rm.mu.Lock()
		isCurrent := (rm.cmd == c)
		rm.mu.Unlock()
		if isCurrent && err != nil {
			crashes := rm.watchdog.RecordCrash()
			log.Printf("Inference process exited unexpectedly (%v), crash streak=%d", err, crashes)
			if crashes >= rm.watchdog.cfg.MaxConsecCrash {
				rm.TriggerDeterministicRollback(mdl, fmt.Sprintf("process_crash_streak_%d", crashes), 0)
			}
		}
	}(cmd, curModel)
	return nil
}

// TriggerDeterministicRollback executes an atomic <300ms slot A restore, restarts the supervised runner,
// quarantines the faulty deployment tag, and records the incident.
func (rm *RuntimeManager) TriggerDeterministicRollback(modelName, reason string, klScore float64) {
	if modelName == "" {
		return
	}
	fromTag, toTag, elapsed, err := rm.slots.Rollback(modelName)
	elapsedMs := float64(elapsed.Microseconds()) / 1000.0
	if err != nil {
		log.Printf("Rollback skipped/failed for %s: %v", modelName, err)
		return
	}

	msnap := rm.slots.ManifestSnapshot(modelName)
	m := &msnap
	restoredPath := rm.activePathForLaunch(modelName)

	rm.mu.Lock()
	rm.activeModel = modelName
	rm.activeTag = toTag
	if m != nil {
		rm.activeSlot = m.ActiveSlot
		rm.activeFormat = m.ActiveFormat
		rm.loraPath = m.ActiveLoraPath
	}
	if fromTag != "" && fromTag != toTag {
		rm.quarantinedModel = modelName
		rm.quarantinedTag = fromTag
	}
	runnerBin := rm.runnerBin
	loraPath := rm.loraPath
	shouldRestart := rm.shouldAutoRunLocked(runnerBin) && restoredPath != ""
	st := rm.store
	rm.mu.Unlock()
	if fromTag != "" && fromTag != toTag && st != nil {
		_ = st.SetState("quarantined_model", modelName)
		_ = st.SetState("quarantined_tag", fromTag)
	}

	if shouldRestart {
		if lerr := rm.LaunchRunner(runnerBin, restoredPath, loraPath); lerr != nil {
			log.Printf("[CIRCUIT-BREAKER] Runner restart after rollback failed: %v", lerr)
		}
	}

	hw := SampleHardwareHealth(rm.cgConfig)
	rm.watchdog.ResetWindow()
	if rm.store != nil {
		_ = rm.store.RecordIncident(IncidentRecord{
			DeviceID:      rm.deviceID,
			ModelName:     modelName,
			FromTag:       fromTag,
			ToTag:         toTag,
			TriggerReason: reason,
			RollbackMs:    elapsedMs,
			KLScore:       klScore,
			TempPeakC:     hw.TempPeakC,
			MemUsedPct:    hw.MemUsedPct,
		})
	}
	log.Printf("[CIRCUIT-BREAKER] Rolled back %s: %s -> %s in %.2fms (reason=%s)", modelName, fromTag, toTag, elapsedMs, reason)
	if rm.onRollback != nil {
		rm.onRollback(fromTag, toTag, reason, elapsedMs)
	}
}

// Handler returns the localhost HTTP handler exposing /health, /metrics, /diagnostics, and /infer.
func (rm *RuntimeManager) Handler() http.Handler {
	localToken := strings.TrimSpace(os.Getenv("MLOPS_LOCAL_TOKEN"))
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		hw := SampleHardwareHealth(rm.cgConfig)
		dec := rm.watchdog.Evaluate(hw)
		aModel, aTag, aSlot, _, qModel, qTag := rm.Snapshot()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":            dec.Status,
			"device_id":         rm.deviceID,
			"model_name":        aModel,
			"model_tag":         aTag,
			"active_slot":       aSlot,
			"quarantined_model": qModel,
			"quarantined_tag":   qTag,
			"hardware":          hw,
			"drift":             dec,
		})
	})

	// Prometheus text exposition endpoint (loopback only, zero inbound WAN exposure).
	mux.HandleFunc("/metrics", func(w http.ResponseWriter, r *http.Request) {
		hw := SampleHardwareHealth(rm.cgConfig)
		dec := rm.watchdog.Evaluate(hw)
		aModel, aTag, aSlot, _, _, _ := rm.Snapshot()
		w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
		var b strings.Builder
		b.WriteString("# HELP mlops_agent_up 1 if the edge agent telemetry listener is up.\n")
		b.WriteString("# TYPE mlops_agent_up gauge\n")
		b.WriteString("mlops_agent_up 1\n")
		b.WriteString("# HELP mlops_inference_latency_ms Sliding-window inference latency quantiles.\n")
		b.WriteString("# TYPE mlops_inference_latency_ms gauge\n")
		fmt.Fprintf(&b, "mlops_inference_latency_ms{quantile=\"0.5\"} %.3f\n", dec.P50LatencyMs)
		fmt.Fprintf(&b, "mlops_inference_latency_ms{quantile=\"0.95\"} %.3f\n", dec.P95LatencyMs)
		fmt.Fprintf(&b, "mlops_inference_latency_ms{quantile=\"0.99\"} %.3f\n", dec.P99LatencyMs)
		fmt.Fprintf(&b, "mlops_inference_fps %.3f\n", dec.FPS)
		fmt.Fprintf(&b, "mlops_drift_kl_score %.6f\n", dec.KLScore)
		fmt.Fprintf(&b, "mlops_avg_confidence %.6f\n", dec.AvgConfidence)
		fmt.Fprintf(&b, "mlops_crash_streak %d\n", dec.CrashStreak)
		fmt.Fprintf(&b, "mlops_samples_in_window %d\n", dec.SamplesInWin)
		fmt.Fprintf(&b, "mlops_memory_used_pct %.2f\n", hw.MemUsedPct)
		fmt.Fprintf(&b, "mlops_cpu_used_pct %.2f\n", hw.CPUUsedPct)
		if hw.TempPeakC >= 0 {
			fmt.Fprintf(&b, "mlops_temp_peak_celsius %.2f\n", hw.TempPeakC)
		}
		fmt.Fprintf(&b, "mlops_model_info{device_id=\"%s\",model=\"%s\",tag=\"%s\",slot=\"%s\"} 1\n",
			promEscapeLabel(rm.deviceID), promEscapeLabel(aModel), promEscapeLabel(aTag), promEscapeLabel(aSlot))
		_, _ = w.Write([]byte(b.String()))
	})

	// Hardware fault & thermal diagnostics (parses NVIDIA Xid kernel errors without sudo).
	mux.HandleFunc("/diagnostics", func(w http.ResponseWriter, r *http.Request) {
		hw := SampleHardwareHealth(rm.cgConfig)
		faults := ProbeGPUFaults()
		if faults == nil {
			faults = []GPUFault{}
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"device_id":        rm.deviceID,
			"hardware":         hw,
			"gpu_faults":       faults,
			"thermal_warning":  hw.ThermalWarning,
			"thermal_critical": hw.ThermalCritical,
		})
	})

	mux.HandleFunc("/infer", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if localToken != "" {
			gotTok := strings.TrimSpace(r.Header.Get("X-MLOps-Local-Token"))
			if gotTok == "" {
				authHdr := strings.TrimSpace(r.Header.Get("Authorization"))
				if strings.HasPrefix(authHdr, "Bearer ") {
					gotTok = strings.TrimSpace(strings.TrimPrefix(authHdr, "Bearer "))
				}
			}
			if gotTok != localToken {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
		}
		r.Body = http.MaxBytesReader(w, r.Body, 4<<20)
		var inp TelemetryInput
		if err := json.NewDecoder(r.Body).Decode(&inp); err != nil {
			http.Error(w, "invalid json", http.StatusBadRequest)
			return
		}
		rm.watchdog.Observe(inp.FeatureBucket, inp.Confidence, inp.LatencyMs)
		hw := SampleHardwareHealth(rm.cgConfig)
		dec := rm.watchdog.Evaluate(hw)
		aModel, aTag, _, _, _, _ := rm.Snapshot()

		// Feed live /infer frame metadata into the Black-Box RAM Flight Recorder.
		if activeFlightRecorder != nil {
			var modelSHA string
			if aModel != "" {
				if sm := rm.slots.LoadManifest(aModel); sm != nil {
					modelSHA = sm.ActiveSHA256
				}
			}
			activeFlightRecorder.Record(FlightFrame{
				FrameID:      inp.PHash,
				ModelName:    aModel,
				ModelTag:     aTag,
				ModelSHA256:  modelSHA,
				Confidence:   inp.Confidence,
				LatencyMs:    inp.LatencyMs,
				SensorStatus: "ok",
			})
		}

		// Active learning hard-example capture on drift or low-confidence detections.
		if (dec.ShouldRollback || inp.Confidence < rm.watchdog.cfg.MinConfidence) && rm.store != nil {
			_ = rm.store.QueueHardExample(HardExampleRecord{
				DeviceID:   rm.deviceID,
				ModelName:  aModel,
				ModelTag:   aTag,
				PHash:      inp.PHash,
				KLScore:    dec.KLScore,
				Confidence: inp.Confidence,
				Metadata:   inp.FrameMeta,
				SampleB64:  inp.SampleB64,
			})
		}

		if dec.ShouldRollback && aModel != "" {
			if activeFlightRecorder != nil {
				var modelSHA string
				if sm := rm.slots.LoadManifest(aModel); sm != nil {
					modelSHA = sm.ActiveSHA256
				}
				activeFlightRecorder.TriggerRollback(aModel, aTag, modelSHA, dec.Reason)
			}
			rm.TriggerDeterministicRollback(aModel, dec.Reason, dec.KLScore)
		} else if aModel != "" && dec.CalibrationStatus != "warming_up" && dec.Status == "online" {
			rm.slots.MarkHealthy(aModel)
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(dec)
	})
	return mux
}
