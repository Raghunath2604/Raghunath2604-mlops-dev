package main

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"
)

const maxFederatedDeltaBytes = 64 * 1024 * 1024 // 64 MiB cap per LoRA delta upload

// SiteThresholdCalibration computes an adapted confidence gate from local site scores
// without exporting raw video frames, pixels, or PII off the device.
type SiteThresholdCalibration struct {
	SampleCount          int     `json:"sample_count"`
	MeanConfidence       float64 `json:"mean_confidence"`
	P10Confidence        float64 `json:"p10_confidence"`
	RecommendedThreshold float64 `json:"recommended_threshold"`
	BucketHistogram      []int32 `json:"bucket_histogram_256"`
}

// CalibrateSiteThresholds derives a bounded site-specific confidence threshold (0.30..0.90)
// and normalized 256-bucket histogram from local inference confidences only.
func CalibrateSiteThresholds(confidences []float64, floor, ceiling float64) (SiteThresholdCalibration, error) {
	if len(confidences) < 10 {
		return SiteThresholdCalibration{}, fmt.Errorf("need >= 10 local samples for threshold calibration (got %d)", len(confidences))
	}
	if floor <= 0 {
		floor = 0.30
	}
	if ceiling <= floor || ceiling > 0.98 {
		ceiling = 0.90
	}
	cp := make([]float64, 0, len(confidences))
	hist := make([]int32, numBuckets)
	sum := 0.0
	for _, c := range confidences {
		if math.IsNaN(c) || c < 0 {
			c = 0
		} else if c > 1 {
			c = 1
		}
		cp = append(cp, c)
		sum += c
		idx := int(c * float64(numBuckets-1))
		if idx >= numBuckets {
			idx = numBuckets - 1
		}
		hist[idx]++
	}
	// Scale histogram to sum to 10000 for ComputeKL compatibility.
	n := len(cp)
	scaled := make([]int32, numBuckets)
	total := int32(0)
	for i := 0; i < numBuckets; i++ {
		if hist[i] > 0 {
			scaled[i] = int32((int64(hist[i]) * 10000) / int64(n))
			total += scaled[i]
		}
	}
	if total < 10000 && len(cp) > 0 {
		idx := int(cp[0] * float64(numBuckets-1))
		scaled[idx] += 10000 - total
	}
	sort.Float64s(cp)
	p10 := cp[int(float64(len(cp)-1)*0.10)]
	rec := p10 * 0.92
	if rec < floor {
		rec = floor
	}
	if rec > ceiling {
		rec = ceiling
	}
	return SiteThresholdCalibration{
		SampleCount:          n,
		MeanConfidence:       sum / float64(n),
		P10Confidence:        p10,
		RecommendedThreshold: math.Round(rec*1000) / 1000,
		BucketHistogram:      scaled,
	}, nil
}

// FederatedDeltaPackage carries an AES-256-GCM encrypted (MLOPSENC1) LoRA adapter delta
// plus privacy-preserving site calibration statistics — zero raw video frames or PII.
type FederatedDeltaPackage struct {
	SchemaVersion    string                   `json:"schema_version"`
	DeviceID         string                   `json:"device_id"`
	BaseModelName    string                   `json:"base_model_name"`
	BaseModelTag     string                   `json:"base_model_tag"`
	AdapterTag       string                   `json:"adapter_tag"`
	PlainSHA256      string                   `json:"plain_sha256"`
	EncryptedBytes   int                      `json:"encrypted_bytes"`
	CipherEnvelopeB64 string                  `json:"cipher_envelope_b64"`
	AAD              string                   `json:"aad"`
	Calibration      SiteThresholdCalibration `json:"calibration"`
	CreatedAtUTC     string                   `json:"created_at_utc"`
}

// PackageEncryptedLoRADelta seals locally produced LoRA weight delta bytes (e.g. .safetensors/.gguf)
// with AES-256-GCM (MLOPSENC1) bound to deviceID:baseModel:adapterTag so only the central registry
// holding the AES-256 key can decrypt and aggregate site adaptations.
func PackageEncryptedLoRADelta(
	deviceID string,
	baseModelName string,
	baseModelTag string,
	adapterTag string,
	rawDelta []byte,
	aesKey []byte,
	cal SiteThresholdCalibration,
) (FederatedDeltaPackage, error) {
	if strings.TrimSpace(deviceID) == "" || strings.TrimSpace(baseModelName) == "" || strings.TrimSpace(adapterTag) == "" {
		return FederatedDeltaPackage{}, errors.New("missing device_id, base_model_name, or adapter_tag")
	}
	if len(rawDelta) == 0 {
		return FederatedDeltaPackage{}, errors.New("empty LoRA delta payload")
	}
	if len(rawDelta) > maxFederatedDeltaBytes {
		return FederatedDeltaPackage{}, fmt.Errorf("LoRA delta %d bytes exceeds %d byte cap", len(rawDelta), maxFederatedDeltaBytes)
	}
	aad := fmt.Sprintf("%s:%s:%s", deviceID, baseModelName, adapterTag)
	sealed, err := EncryptModelAtRest(rawDelta, aesKey, []byte(aad))
	if err != nil {
		return FederatedDeltaPackage{}, err
	}
	pSum := sha256.Sum256(rawDelta)
	return FederatedDeltaPackage{
		SchemaVersion:     "1",
		DeviceID:          deviceID,
		BaseModelName:     baseModelName,
		BaseModelTag:      baseModelTag,
		AdapterTag:        adapterTag,
		PlainSHA256:       hex.EncodeToString(pSum[:]),
		EncryptedBytes:    len(sealed),
		CipherEnvelopeB64: base64.StdEncoding.EncodeToString(sealed),
		AAD:               aad,
		Calibration:       cal,
		CreatedAtUTC:      time.Now().UTC().Format(time.RFC3339),
	}, nil
}
