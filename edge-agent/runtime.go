package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/exec"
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
	loraPath         string
	quarantinedModel string
	quarantinedTag   string
	cgConfig         CgroupConfig
	slots            *SlotManager
	watchdog         *DriftWatchdog
	store            *Store
	deviceID         string
	onRollback       func(fromTag, toTag, reason string, elapsedMs float64)
}

// NewRuntimeManager binds the slot switcher, cgroups v2, watchdog, and WAL SQLite store.
func NewRuntimeManager(deviceID string, cg CgroupConfig, sm *SlotManager, wd *DriftWatchdog, st *Store) *RuntimeManager {
	return &RuntimeManager{
		deviceID: deviceID,
		cgConfig: cg,
		slots:    sm,
		watchdog: wd,
		store:    st,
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

// LaunchRunner starts an external runner (e.g. llama-server for GGUF, trtexec, onnxruntime, hailortcli, rknn)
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

	if strings.TrimSpace(runnerBin) == "" {
		// Passive supervision mode when inference runs as a peer application.
		return nil
	}
	if strings.TrimSpace(modelPath) == "" {
		return nil
	}

	args := buildRunnerArgs(modelPath, loraPath)
	cmd := exec.Command(runnerBin, args...)
	if err := cmd.Start(); err != nil {
		crashes := rm.watchdog.RecordCrash()
		log.Printf("Runtime launch failed (%v), crash streak=%d", err, crashes)
		return err
	}
	rm.cmd = cmd
	rm.loraPath = loraPath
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
	}(cmd, rm.activeModel)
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

	m := rm.slots.LoadManifest(modelName)
	restoredPath := rm.slots.ActiveBinaryPath(modelName)

	rm.mu.Lock()
	rm.activeModel = modelName
	rm.activeTag = toTag
	if m != nil {
		rm.activeSlot = m.ActiveSlot
		rm.loraPath = m.ActiveLoraPath
	}
	if fromTag != "" && fromTag != toTag {
		rm.quarantinedModel = modelName
		rm.quarantinedTag = fromTag
	}
	runnerBin := rm.runnerBin
	loraPath := rm.loraPath
	rm.mu.Unlock()

	if strings.TrimSpace(runnerBin) != "" && restoredPath != "" {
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

// Handler returns the localhost HTTP handler exposing /health and /infer telemetry ingress.
func (rm *RuntimeManager) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		hw := SampleHardwareHealth(rm.cgConfig)
		dec := rm.watchdog.Evaluate(hw)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":      dec.Status,
			"device_id":   rm.deviceID,
			"model_name":  rm.activeModel,
			"model_tag":   rm.activeTag,
			"active_slot": rm.activeSlot,
			"hardware":    hw,
			"drift":       dec,
		})
	})

	mux.HandleFunc("/infer", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var inp TelemetryInput
		if err := json.NewDecoder(r.Body).Decode(&inp); err != nil {
			http.Error(w, "invalid json", http.StatusBadRequest)
			return
		}
		rm.watchdog.Observe(inp.FeatureBucket, inp.Confidence, inp.LatencyMs)
		hw := SampleHardwareHealth(rm.cgConfig)
		dec := rm.watchdog.Evaluate(hw)

		// Active learning hard-example capture on drift or low-confidence detections.
		if (dec.ShouldRollback || inp.Confidence < rm.watchdog.cfg.MinConfidence) && rm.store != nil {
			_ = rm.store.QueueHardExample(HardExampleRecord{
				DeviceID:   rm.deviceID,
				ModelName:  rm.activeModel,
				ModelTag:   rm.activeTag,
				PHash:      inp.PHash,
				KLScore:    dec.KLScore,
				Confidence: inp.Confidence,
				Metadata:   inp.FrameMeta,
				SampleB64:  inp.SampleB64,
			})
		}

		if dec.ShouldRollback && rm.activeModel != "" {
			rm.TriggerDeterministicRollback(rm.activeModel, dec.Reason, dec.KLScore)
		} else if rm.activeModel != "" {
			rm.slots.MarkHealthy(rm.activeModel)
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(dec)
	})
	return mux
}
