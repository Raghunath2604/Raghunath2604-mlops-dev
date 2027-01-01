package main

import (
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
)

// IsInShadowCohort deterministically assigns a device to a percentage rollout bucket (0..99)
// using SHA-256(experimentID:deviceID) so membership never flickers across restarts.
func IsInShadowCohort(experimentID, deviceID string, rolloutPct int) bool {
	if rolloutPct <= 0 {
		return false
	}
	if rolloutPct >= 100 {
		return true
	}
	sum := sha256.Sum256([]byte(strings.TrimSpace(experimentID) + ":" + strings.TrimSpace(deviceID)))
	bucket := binary.BigEndian.Uint32(sum[:4]) % 100
	return int(bucket) < rolloutPct
}

// ShadowSample records one paired Champion (Slot A) vs Challenger (Slot B) inference observation.
// Challenger outputs are strictly observational and never drive live hardware actuators.
type ShadowSample struct {
	ChampionClass      int
	ChampionConfidence float64
	ChampionLatencyMs  float64
	ChallengerClass    int
	ChallengerConf     float64
	ChallengerLatMs    float64
}

// ShadowReport summarizes live silent Champion/Challenger parity and delegates final gating to EvaluateShadowDiff.
type ShadowReport struct {
	ExperimentID     string           `json:"experiment_id"`
	ChampionTag      string           `json:"champion_tag"`
	ChallengerTag    string           `json:"challenger_tag"`
	SampleCount      int              `json:"sample_count"`
	ChampionAvgConf  float64          `json:"champion_avg_conf"`
	ChallengerAvgConf float64         `json:"challenger_avg_conf"`
	ChampionP95Ms    float64          `json:"champion_p95_ms"`
	ChallengerP95Ms  float64          `json:"challenger_p95_ms"`
	ClassMismatchPct float64          `json:"class_mismatch_rate"`
	Evaluation       ShadowEvalResult `json:"evaluation"`
}

// ShadowSession accumulates paired observations over a bounded window and evaluates promotion safety.
type ShadowSession struct {
	mu            sync.Mutex
	experimentID  string
	championTag   string
	challengerTag string
	thresholds    ShadowThresholds
	maxWindow     int
	champConfs    []float64
	challConfs    []float64
	champLats     []float64
	challLats     []float64
	mismatches    int
	total         int
}

// NewShadowSession starts a silent Champion vs Challenger comparison cohort.
func NewShadowSession(experimentID, championTag, challengerTag string, thr ShadowThresholds, maxWindow int) (*ShadowSession, error) {
	if strings.TrimSpace(experimentID) == "" || strings.TrimSpace(championTag) == "" || strings.TrimSpace(challengerTag) == "" {
		return nil, errors.New("shadow session requires experiment_id, champion_tag, and challenger_tag")
	}
	if maxWindow <= 0 {
		maxWindow = 500
	}
	return &ShadowSession{
		experimentID:  experimentID,
		championTag:   championTag,
		challengerTag: challengerTag,
		thresholds:    thr,
		maxWindow:     maxWindow,
	}, nil
}

// Observe ingests a paired frame observation from live Slot A and silent shadow Slot B.
func (s *ShadowSession) Observe(sample ShadowSample) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.champConfs = append(s.champConfs, sample.ChampionConfidence)
	s.challConfs = append(s.challConfs, sample.ChallengerConf)
	s.champLats = append(s.champLats, sample.ChampionLatencyMs)
	s.challLats = append(s.challLats, sample.ChallengerLatMs)
	if sample.ChampionClass != sample.ChallengerClass {
		s.mismatches++
	}
	s.total++
	if len(s.champConfs) > s.maxWindow {
		s.champConfs = s.champConfs[len(s.champConfs)-s.maxWindow:]
		s.challConfs = s.challConfs[len(s.challConfs)-s.maxWindow:]
		s.champLats = s.champLats[len(s.champLats)-s.maxWindow:]
		s.challLats = s.challLats[len(s.challLats)-s.maxWindow:]
	}
}

func meanFloat(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	sum := 0.0
	for _, v := range xs {
		sum += v
	}
	return sum / float64(len(xs))
}

func percentile95(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	cp := append([]float64(nil), xs...)
	sort.Float64s(cp)
	idx := int(float64(len(cp)-1) * 0.95)
	if idx < 0 {
		idx = 0
	}
	return cp[idx]
}

// Report computes live accuracy/latency comparison and returns pass | hold | rollback via EvaluateShadowDiff.
func (s *ShadowSession) Report(klDivergence float64) ShadowReport {
	s.mu.Lock()
	n := len(s.champConfs)
	cAvg := meanFloat(s.champConfs)
	bAvg := meanFloat(s.challConfs)
	cP95 := percentile95(s.champLats)
	bP95 := percentile95(s.challLats)
	mismatchRate := 0.0
	if s.total > 0 {
		mismatchRate = float64(s.mismatches) / float64(s.total)
	}
	expID := s.experimentID
	champ := s.championTag
	chall := s.challengerTag
	thr := s.thresholds
	s.mu.Unlock()

	eval := EvaluateShadowDiff(ShadowEvalInput{
		SampleCount:       n,
		SlotAConfidence:   cAvg,
		SlotBConfidence:   bAvg,
		SlotAP95Ms:        cP95,
		SlotBP95Ms:        bP95,
		KLDivergence:      klDivergence,
		ClassMismatchRate: mismatchRate,
	}, thr)

	return ShadowReport{
		ExperimentID:      expID,
		ChampionTag:       champ,
		ChallengerTag:     chall,
		SampleCount:       n,
		ChampionAvgConf:   cAvg,
		ChallengerAvgConf: bAvg,
		ChampionP95Ms:     cP95,
		ChallengerP95Ms:   bP95,
		ClassMismatchPct:  mismatchRate,
		Evaluation:        eval,
	}
}

// FormatSummary renders a concise single-line operational status string for telemetry/logs.
func (r ShadowReport) FormatSummary() string {
	return fmt.Sprintf("shadow[%s] %s vs %s n=%d verdict=%s conf_drop=%.3f p95_ratio=%.2fx mismatch=%.1f%%",
		r.ExperimentID, r.ChampionTag, r.ChallengerTag, r.SampleCount,
		r.Evaluation.Verdict, r.Evaluation.ConfidenceDrop, r.Evaluation.P95Ratio, r.ClassMismatchPct*100)
}
