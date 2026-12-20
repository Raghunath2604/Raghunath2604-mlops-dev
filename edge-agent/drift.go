package main

import (
	"fmt"
	"math"
	"sort"
	"sync"
)

// Fixed-point KL divergence using a precomputed scaled integer lookup table
// so drift monitoring uses negligible CPU across ARM Cortex-A / Jetson devices.

const numBuckets = 256

var logTable [10000]int32

func init() {
	for i := 1; i < 10000; i++ {
		logTable[i] = int32(math.Log(float64(i)) * 1000.0)
	}
	logTable[0] = logTable[1]
}

func getLog(val int32) int32 {
	if val < 0 {
		val = 0
	}
	if val >= 10000 {
		return int32(math.Log(float64(val)) * 1000.0)
	}
	return logTable[val]
}

// ComputeKL calculates fixed-point KL(P || Q) where P and Q are 256-bucket histograms summing to 10000.
func ComputeKL(p, q []int32) float64 {
	if len(p) != len(q) || len(p) != numBuckets {
		return 0.0
	}
	var klSum int32
	for i := 0; i < numBuckets; i++ {
		pi := p[i]
		qi := q[i]
		if pi == 0 {
			continue
		}
		if qi == 0 {
			qi = 1 // Laplace smoothing epsilon
		}
		klSum += pi * (getLog(pi) - getLog(qi))
	}
	return float64(klSum) / 10000000.0
}

// BaselineDistribution generates a default Gaussian baseline across 256 buckets summing to 10000.
func BaselineDistribution() []int32 {
	dist := make([]int32, numBuckets)
	dist[127] = 2500
	dist[128] = 5000
	dist[129] = 2500
	return dist
}

// DriftConfig holds circuit-breaker health gates evaluated locally in <1ms.
type DriftConfig struct {
	WindowSize         int
	MinSamplesForDrift int
	KLWarn             float64
	KLAlert            float64
	MinConfidence      float64
	MaxP95LatMs        float64
	MaxConsecCrash     int
}

// DefaultDriftConfig returns deterministic thresholds for edge vision and SLM workloads.
func DefaultDriftConfig() DriftConfig {
	return DriftConfig{
		WindowSize:         200,
		MinSamplesForDrift: 20,
		KLWarn:             0.40,
		KLAlert:            0.70,
		MinConfidence:      0.45,
		MaxP95LatMs:        150.0,
		MaxConsecCrash:     3,
	}
}

// HealthDecision describes the circuit breaker verdict from live telemetry.
type HealthDecision struct {
	Status               string  `json:"status"` // online | warning | drift
	CalibrationStatus    string  `json:"calibration_status,omitempty"` // warming_up | calibrated
	ShouldRollback       bool    `json:"should_rollback"`
	DegradeAction        string  `json:"degrade_action,omitempty"`
	RecommendedBatchSize int     `json:"recommended_batch_size"`
	Reason               string  `json:"reason,omitempty"`
	KLScore              float64 `json:"kl_score"`
	AvgConfidence        float64 `json:"avg_confidence"`
	P50LatencyMs         float64 `json:"p50_latency_ms"`
	P95LatencyMs         float64 `json:"p95_latency_ms"`
	P99LatencyMs         float64 `json:"p99_latency_ms"`
	FPS                  float64 `json:"fps"`
	SamplesInWin         int     `json:"samples_in_window"`
	CrashStreak          int     `json:"crash_streak"`
}

// DriftWatchdog tracks real inference outputs inside a bounded sliding window.
type DriftWatchdog struct {
	mu              sync.Mutex
	cfg             DriftConfig
	baseline        []int32
	autoCalibrate   bool
	calibrated      bool
	warmupTarget    int
	lastResetStamp  string
	buckets         []int
	confidences     []float64
	latencies       []float64
	crashStreak     int
	totalSamples    int64
}

// NewDriftWatchdog constructs a sliding-window drift and latency circuit breaker.
func NewDriftWatchdog(cfg DriftConfig, baseline []int32) *DriftWatchdog {
	if cfg.WindowSize <= 0 {
		cfg.WindowSize = 200
	}
	cal := len(baseline) == numBuckets
	if !cal {
		baseline = BaselineDistribution()
	}
	return &DriftWatchdog{
		cfg:        cfg,
		baseline:   baseline,
		calibrated: cal,
	}
}

// NewAutoCalibratingWatchdog starts uncalibrated and locks the baseline histogram from the first
// warmupTarget real edge inference samples so diverse production sensors do not false-trip on boot.
func NewAutoCalibratingWatchdog(cfg DriftConfig, warmupTarget int) *DriftWatchdog {
	if warmupTarget <= 0 {
		warmupTarget = 20
	}
	wd := NewDriftWatchdog(cfg, nil)
	wd.autoCalibrate = true
	wd.calibrated = false
	wd.warmupTarget = warmupTarget
	return wd
}

// UpdateConfig dynamically applies remote control-plane threshold updates safely.
func (w *DriftWatchdog) UpdateConfig(klWarn, klAlert float64) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if klWarn > 0 && klWarn < 10 {
		w.cfg.KLWarn = klWarn
	}
	if klAlert > 0 && klAlert < 10 {
		w.cfg.KLAlert = klAlert
	}
}

// ResetBaseline clears calibration and sliding samples so the watchdog captures a fresh baseline.
func (w *DriftWatchdog) ResetBaseline(stamp string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.buckets = nil
	w.confidences = nil
	w.latencies = nil
	w.crashStreak = 0
	w.calibrated = false
	w.autoCalibrate = true
	if w.warmupTarget <= 0 {
		w.warmupTarget = 20
	}
	w.lastResetStamp = stamp
}

// LastResetStamp returns the last applied remote baseline reset timestamp token.
func (w *DriftWatchdog) LastResetStamp() string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.lastResetStamp
}

// Observe records an inference output sample into the sliding window.
func (w *DriftWatchdog) Observe(bucket int, confidence, latencyMs float64) {
	w.mu.Lock()
	defer w.mu.Unlock()

	if bucket < 0 {
		bucket = 0
	} else if bucket >= numBuckets {
		bucket = numBuckets - 1
	}

	w.buckets = append(w.buckets, bucket)
	w.confidences = append(w.confidences, confidence)
	w.latencies = append(w.latencies, latencyMs)
	w.totalSamples++
	w.crashStreak = 0

	if len(w.buckets) > w.cfg.WindowSize {
		w.buckets = w.buckets[len(w.buckets)-w.cfg.WindowSize:]
		w.confidences = w.confidences[len(w.confidences)-w.cfg.WindowSize:]
		w.latencies = w.latencies[len(w.latencies)-w.cfg.WindowSize:]
	}
	if w.autoCalibrate && !w.calibrated && len(w.buckets) >= w.warmupTarget {
		calHist := make([]int32, numBuckets)
		nn := len(w.buckets)
		scale := int32(10000 / nn)
		rem := 10000 - (int(scale) * nn)
		for i, b := range w.buckets {
			calHist[b] += scale
			if i < rem {
				calHist[b]++
			}
		}
		w.baseline = calHist
		w.calibrated = true
	}
}

// RecordCrash increments the runner crash streak when the inference child exits unexpectedly.
func (w *DriftWatchdog) RecordCrash() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.crashStreak++
	return w.crashStreak
}

// ResetWindow clears the sliding window after an atomic rollback to Slot A.
func (w *DriftWatchdog) ResetWindow() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.buckets = nil
	w.confidences = nil
	w.latencies = nil
	w.crashStreak = 0
}

// Evaluate checks KL divergence, mean confidence, P95 latency, crash streak, and host thermals/OOM.
func (w *DriftWatchdog) Evaluate(hw HardwareHealthSnapshot) HealthDecision {
	w.mu.Lock()
	n := len(w.buckets)
	bucketsCopy := make([]int, n)
	copy(bucketsCopy, w.buckets)
	confsCopy := make([]float64, n)
	copy(confsCopy, w.confidences)
	latsCopy := make([]float64, n)
	copy(latsCopy, w.latencies)
	crashes := w.crashStreak
	isCalibrated := w.calibrated
	isAuto := w.autoCalibrate
	baselineCopy := make([]int32, len(w.baseline))
	copy(baselineCopy, w.baseline)
	w.mu.Unlock()

	recBatch := hw.RecommendedBatchSize
	if recBatch <= 0 {
		recBatch = 4
	}
	dec := HealthDecision{
		Status:               "online",
		RecommendedBatchSize: recBatch,
		SamplesInWin:         n,
		CrashStreak:          crashes,
		AvgConfidence:        0.95,
	}

	if crashes >= w.cfg.MaxConsecCrash {
		dec.Status = "drift"
		dec.ShouldRollback = true
		dec.DegradeAction = "atomic_rollback"
		dec.Reason = fmt.Sprintf("runtime_crash_streak_%d", crashes)
		return dec
	}

	if hw.ThermalCritical || hw.OOMRisk {
		dec.Status = "drift"
		dec.ShouldRollback = true
		dec.DegradeAction = "atomic_rollback"
		dec.Reason = hw.Reason
		return dec
	}

	if hw.DegradeBatchSize || hw.ThermalWarning {
		dec.DegradeAction = "reduce_batch_size"
		dec.RecommendedBatchSize = 1
	}

	if n == 0 {
		if hw.ThermalWarning || hw.DegradeBatchSize {
			dec.Status = "warning"
			dec.Reason = hw.Reason
			if dec.Reason == "" {
				dec.Reason = fmt.Sprintf("thermal_warning_%.1fC", hw.TempPeakC)
			}
		}
		return dec
	}

	// Build normalized current histogram summing to 10000.
	curr := make([]int32, numBuckets)
	scale := int32(10000 / n)
	rem := 10000 - (int(scale) * n)
	var confSum float64
	for i := 0; i < n; i++ {
		curr[bucketsCopy[i]] += scale
		if i < rem {
			curr[bucketsCopy[i]]++
		}
		confSum += confsCopy[i]
	}

	dec.KLScore = math.Round(ComputeKL(baselineCopy, curr)*10000) / 10000
	if isAuto && !isCalibrated {
		dec.KLScore = 0.0
	}
	dec.AvgConfidence = math.Round((confSum/float64(n))*10000) / 10000

	sort.Float64s(latsCopy)
	p50Idx := int(math.Ceil(0.50*float64(n))) - 1
	p95Idx := int(math.Ceil(0.95*float64(n))) - 1
	p99Idx := int(math.Ceil(0.99*float64(n))) - 1
	for _, idx := range []*int{&p50Idx, &p95Idx, &p99Idx} {
		if *idx < 0 {
			*idx = 0
		}
		if *idx >= n {
			*idx = n - 1
		}
	}
	dec.P50LatencyMs = math.Round(latsCopy[p50Idx]*100) / 100
	dec.P95LatencyMs = math.Round(latsCopy[p95Idx]*100) / 100
	dec.P99LatencyMs = math.Round(latsCopy[p99Idx]*100) / 100
	if dec.P50LatencyMs > 0 {
		dec.FPS = math.Round((1000.0/dec.P50LatencyMs)*10) / 10
	}

	minDriftSamples := w.cfg.MinSamplesForDrift
	if minDriftSamples <= 0 {
		minDriftSamples = 20
	}
	statisticallyReady := (!isAuto || isCalibrated) && n >= minDriftSamples
	if statisticallyReady {
		dec.CalibrationStatus = "calibrated"
	} else {
		dec.CalibrationStatus = "warming_up"
	}

	if statisticallyReady && dec.KLScore >= w.cfg.KLAlert {
		dec.Status = "drift"
		dec.ShouldRollback = true
		dec.Reason = fmt.Sprintf("kl_divergence_breach_%.3f>=%.2f", dec.KLScore, w.cfg.KLAlert)
		return dec
	}
	if n >= 5 && dec.AvgConfidence < w.cfg.MinConfidence {
		dec.Status = "drift"
		dec.ShouldRollback = true
		dec.Reason = fmt.Sprintf("confidence_drop_%.3f<%.2f", dec.AvgConfidence, w.cfg.MinConfidence)
		return dec
	}
	if statisticallyReady && w.cfg.MaxP95LatMs > 0 && dec.P95LatencyMs > w.cfg.MaxP95LatMs {
		dec.Status = "drift"
		dec.ShouldRollback = true
		dec.Reason = fmt.Sprintf("p95_latency_breach_%.1fms>%.1fms", dec.P95LatencyMs, w.cfg.MaxP95LatMs)
		return dec
	}
	if (statisticallyReady && dec.KLScore >= w.cfg.KLWarn) || hw.ThermalWarning || hw.DegradeBatchSize {
		dec.Status = "warning"
		if statisticallyReady && dec.KLScore >= w.cfg.KLWarn {
			dec.Reason = fmt.Sprintf("kl_warning_%.3f", dec.KLScore)
		} else if hw.Reason != "" {
			dec.Reason = hw.Reason
		} else {
			dec.Reason = fmt.Sprintf("thermal_warning_%.1fC", hw.TempPeakC)
		}
	}
	return dec
}
