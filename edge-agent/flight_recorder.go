package main

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const (
	defaultFlightRetention   = 10 * time.Second
	defaultFlightPreWindow   = 5 * time.Second
	defaultFlightPostWindow  = 5 * time.Second
	defaultFlightMaxRAMBytes = 2 * 1024 * 1024 // ~2 MiB rolling clip budget in RAM
	defaultConfTrigger       = 0.65
)

// FlightFrame represents one timestamped inference/sensor snapshot retained inside the RAM ring buffer.
type FlightFrame struct {
	TimestampMS  int64             `json:"ts_ms"`
	FrameID      string            `json:"frame_id"`
	ModelName    string            `json:"model_name"`
	ModelTag     string            `json:"model_tag"`
	ModelSHA256  string            `json:"model_sha256,omitempty"`
	Confidence   float64           `json:"confidence"`
	LatencyMs    float64           `json:"latency_ms"`
	SensorStatus string            `json:"sensor_status,omitempty"` // ok | disconnected | degraded
	Meta         map[string]string `json:"meta,omitempty"`
	ClipBytes    []byte            `json:"-"` // Optional small frame/telemetry payload, excluded from raw JSON metadata
}

// FlightClip is a frozen pre/post-event failure clip emitted when confidence dips, sensors drop, or rollback triggers.
type FlightClip struct {
	ClipID        string        `json:"clip_id"`
	DeviceID      string        `json:"device_id"`
	TriggerReason string        `json:"trigger_reason"` // low_confidence | sensor_disconnect | watchdog_rollback | manual
	TriggerTSMS   int64         `json:"trigger_ts_ms"`
	ModelName     string        `json:"model_name"`
	ModelTag      string        `json:"model_tag"`
	ModelSHA256   string        `json:"model_sha256,omitempty"`
	MinConfidence float64       `json:"min_confidence"`
	FrameCount    int           `json:"frame_count"`
	TotalBytes    int           `json:"total_bytes"`
	ClipSHA256    string        `json:"clip_sha256"`
	Frames        []FlightFrame `json:"frames"`
	CreatedAtUTC  string        `json:"created_at_utc"`
}

type pendingFreeze struct {
	clip        FlightClip
	closeAtMS   int64
	startFromMS int64
}

// FlightRecorder keeps the last 10 seconds of sensor/frame metadata (bounded by ~2 MiB RAM)
// and freezes [-5s, +5s] clips on anomalies into SQLite WAL hard_examples for unmetered Wi-Fi upload.
type FlightRecorder struct {
	mu          sync.Mutex
	deviceID    string
	retention   time.Duration
	preWindow   time.Duration
	postWindow  time.Duration
	maxRAMBytes int
	confTrigger float64
	frames      []FlightFrame
	ramBytes    int
	pending     []pendingFreeze
	store       *Store
	clipDir     string
	seq         int64
}

// NewFlightRecorder constructs a bounded RAM rolling recorder.
// When st is non-nil, finalized clips are queued directly into SQLite WAL hard_examples for Wi-Fi sync.
func NewFlightRecorder(deviceID, stateDir string, st *Store) *FlightRecorder {
	clipDir := ""
	if stateDir != "" {
		clipDir = filepath.Join(stateDir, "flight_clips")
		_ = os.MkdirAll(clipDir, 0o755)
	}
	return &FlightRecorder{
		deviceID:    deviceID,
		retention:   defaultFlightRetention,
		preWindow:   defaultFlightPreWindow,
		postWindow:  defaultFlightPostWindow,
		maxRAMBytes: defaultFlightMaxRAMBytes,
		confTrigger: defaultConfTrigger,
		store:       st,
		clipDir:     clipDir,
	}
}

func frameBytesSize(f FlightFrame) int {
	return len(f.ClipBytes) + len(f.FrameID) + len(f.ModelName) + len(f.ModelTag) + 128
}

// Record ingests one inference frame into the rolling RAM ring buffer, automatically triggering
// a frozen [-5s, +5s] clip on confidence < 0.65 or sensor disconnect, and finalizing ready clips.
func (fr *FlightRecorder) Record(f FlightFrame) []FlightClip {
	if f.TimestampMS <= 0 {
		f.TimestampMS = time.Now().UnixMilli()
	}
	fr.mu.Lock()
	fr.frames = append(fr.frames, f)
	fr.ramBytes += frameBytesSize(f)
	fr.pruneLocked(f.TimestampMS)

	// Trigger automatically on low confidence (< 0.65) or sensor disconnect when no identical trigger is open.
	if f.SensorStatus == "disconnected" {
		fr.startFreezeLocked("sensor_disconnect", f)
	} else if f.Confidence > 0 && f.Confidence < fr.confTrigger {
		fr.startFreezeLocked("low_confidence", f)
	}

	ready := fr.finalizeReadyLocked(f.TimestampMS)
	fr.mu.Unlock()

	for _, c := range ready {
		fr.persistClip(c)
	}
	return ready
}

// TriggerRollback freezes a clip immediately on watchdog rollback (including available post-event frames via Flush).
func (fr *FlightRecorder) TriggerRollback(modelName, modelTag, modelSHA, reason string) FlightClip {
	nowMS := time.Now().UnixMilli()
	f := FlightFrame{
		TimestampMS:  nowMS,
		FrameID:      fmt.Sprintf("rb-%d", nowMS),
		ModelName:    modelName,
		ModelTag:     modelTag,
		ModelSHA256:  modelSHA,
		SensorStatus: "rollback",
	}
	fr.mu.Lock()
	fr.seq++
	clip := fr.buildClipLocked(fmt.Sprintf("clip-%s-%d", fr.deviceID, fr.seq), "watchdog_rollback:"+reason, f, nowMS-fr.preWindow.Milliseconds(), nowMS)
	fr.mu.Unlock()
	fr.persistClip(clip)
	return clip
}

// Flush force-finalizes any pending post-event clip captures (useful on shutdown or deterministic tests).
func (fr *FlightRecorder) Flush() []FlightClip {
	fr.mu.Lock()
	var ready []FlightClip
	for _, p := range fr.pending {
		clip := fr.buildClipLocked(p.clip.ClipID, p.clip.TriggerReason, FlightFrame{
			TimestampMS: p.clip.TriggerTSMS,
			ModelName:   p.clip.ModelName,
			ModelTag:    p.clip.ModelTag,
			ModelSHA256: p.clip.ModelSHA256,
		}, p.startFromMS, p.closeAtMS)
		ready = append(ready, clip)
	}
	fr.pending = nil
	fr.mu.Unlock()
	for _, c := range ready {
		fr.persistClip(c)
	}
	return ready
}

// BufferedStats returns current RAM frame count and byte usage.
func (fr *FlightRecorder) BufferedStats() (count int, bytesUsed int) {
	fr.mu.Lock()
	defer fr.mu.Unlock()
	return len(fr.frames), fr.ramBytes
}

func (fr *FlightRecorder) pruneLocked(nowMS int64) {
	cutoff := nowMS - fr.retention.Milliseconds()
	drop := 0
	for drop < len(fr.frames) && fr.frames[drop].TimestampMS < cutoff {
		fr.ramBytes -= frameBytesSize(fr.frames[drop])
		drop++
	}
	if drop > 0 {
		fr.frames = append([]FlightFrame(nil), fr.frames[drop:]...)
	}
	for fr.ramBytes > fr.maxRAMBytes && len(fr.frames) > 1 {
		fr.ramBytes -= frameBytesSize(fr.frames[0])
		fr.frames = fr.frames[1:]
	}
	if fr.ramBytes < 0 {
		fr.ramBytes = 0
	}
}

func (fr *FlightRecorder) startFreezeLocked(reason string, f FlightFrame) {
	// Avoid flooding duplicate overlapping clips for the same trigger reason.
	for _, p := range fr.pending {
		if p.clip.TriggerReason == reason && f.TimestampMS < p.closeAtMS {
			return
		}
	}
	fr.seq++
	clipID := fmt.Sprintf("clip-%s-%d", fr.deviceID, fr.seq)
	fr.pending = append(fr.pending, pendingFreeze{
		clip: FlightClip{
			ClipID:        clipID,
			DeviceID:      fr.deviceID,
			TriggerReason: reason,
			TriggerTSMS:   f.TimestampMS,
			ModelName:     f.ModelName,
			ModelTag:      f.ModelTag,
			ModelSHA256:   f.ModelSHA256,
		},
		startFromMS: f.TimestampMS - fr.preWindow.Milliseconds(),
		closeAtMS:   f.TimestampMS + fr.postWindow.Milliseconds(),
	})
}

func (fr *FlightRecorder) finalizeReadyLocked(nowMS int64) []FlightClip {
	if len(fr.pending) == 0 {
		return nil
	}
	var ready []FlightClip
	var keep []pendingFreeze
	for _, p := range fr.pending {
		if nowMS >= p.closeAtMS {
			clip := fr.buildClipLocked(p.clip.ClipID, p.clip.TriggerReason, FlightFrame{
				TimestampMS: p.clip.TriggerTSMS,
				ModelName:   p.clip.ModelName,
				ModelTag:    p.clip.ModelTag,
				ModelSHA256: p.clip.ModelSHA256,
			}, p.startFromMS, p.closeAtMS)
			ready = append(ready, clip)
		} else {
			keep = append(keep, p)
		}
	}
	fr.pending = keep
	return ready
}

func (fr *FlightRecorder) buildClipLocked(clipID, reason string, trigger FlightFrame, fromMS, toMS int64) FlightClip {
	var selected []FlightFrame
	minConf := 1.0
	hasConf := false
	totalBytes := 0
	for _, f := range fr.frames {
		if f.TimestampMS >= fromMS && f.TimestampMS <= toMS {
			selected = append(selected, f)
			totalBytes += len(f.ClipBytes)
			if f.Confidence > 0 && (!hasConf || f.Confidence < minConf) {
				minConf = f.Confidence
				hasConf = true
			}
		}
	}
	if !hasConf {
		minConf = 0
	}
	clip := FlightClip{
		ClipID:        clipID,
		DeviceID:      fr.deviceID,
		TriggerReason: reason,
		TriggerTSMS:   trigger.TimestampMS,
		ModelName:     trigger.ModelName,
		ModelTag:      trigger.ModelTag,
		ModelSHA256:   trigger.ModelSHA256,
		MinConfidence: minConf,
		FrameCount:    len(selected),
		TotalBytes:    totalBytes,
		Frames:        selected,
		CreatedAtUTC:  time.Now().UTC().Format(time.RFC3339),
	}
	raw, _ := json.Marshal(clip)
	sum := sha256.Sum256(raw)
	clip.ClipSHA256 = hex.EncodeToString(sum[:])
	return clip
}

func (fr *FlightRecorder) persistClip(clip FlightClip) {
	raw, err := json.Marshal(clip)
	if err != nil {
		return
	}
	if fr.clipDir != "" {
		out := filepath.Join(fr.clipDir, safeName(clip.ClipID)+".json")
		tmp := out + ".tmp"
		if werr := os.WriteFile(tmp, raw, 0o600); werr == nil {
			_ = os.Rename(tmp, out)
		}
	}
	if fr.store != nil {
		metaBytes, _ := json.Marshal(map[string]interface{}{
			"clip_id":        clip.ClipID,
			"trigger_reason": clip.TriggerReason,
			"frame_count":    clip.FrameCount,
			"clip_sha256":    clip.ClipSHA256,
		})
		b64 := ""
		// Keep inline SQLite blob bounded to 2 MiB; larger clips stay referenced on disk by clip_id.
		if len(raw) <= defaultFlightMaxRAMBytes {
			b64 = base64.StdEncoding.EncodeToString(raw)
		}
		_ = fr.store.QueueHardExample(HardExampleRecord{
			DeviceID:   fr.deviceID,
			ModelName:  clip.ModelName,
			ModelTag:   clip.ModelTag,
			PHash:      "flight-" + clip.ClipSHA256[:16],
			Confidence: clip.MinConfidence,
			Metadata:   string(metaBytes),
			SampleB64:  b64,
			CreatedAt:  clip.CreatedAtUTC,
		})
	}
}
