package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const defaultBenchTwinModelURL = "https://mlopsde.me/dl/bench_twin.xml"

// ReplayBundle links an edge incident directly to its exact model digest, driver ABI fingerprint,
// frozen flight-recorder clip metadata, and the MuJoCo Live Edge Bench Twin replay link.
type ReplayBundle struct {
	SchemaVersion       string            `json:"schema_version"`
	ReplayID            string            `json:"replay_id"`
	DeviceID            string            `json:"device_id"`
	ModelName           string            `json:"model_name"`
	FromTag             string            `json:"from_tag"`
	ToTag               string            `json:"to_tag"`
	ModelSHA256         string            `json:"model_sha256,omitempty"`
	TriggerReason       string            `json:"trigger_reason"`
	RollbackMs          float64           `json:"rollback_ms"`
	KLScore             float64           `json:"kl_score"`
	TempPeakC           float64           `json:"temp_peak_c"`
	MemUsedPct          float64           `json:"mem_used_pct"`
	HWClass             string            `json:"hw_class"`
	Arch                string            `json:"arch"`
	BoardModel          string            `json:"board_model,omitempty"`
	DriverVersions      map[string]string `json:"driver_versions,omitempty"`
	HardwareFingerprint string            `json:"hardware_fingerprint,omitempty"`
	FlightClipID        string            `json:"flight_clip_id,omitempty"`
	FlightClipSHA256    string            `json:"flight_clip_sha256,omitempty"`
	SimulatorModelURL   string            `json:"simulator_model_url"`
	MujocoLiveURL       string            `json:"mujoco_live_url"`
	IncidentTimestamp   string            `json:"incident_timestamp"`
	ReplaySHA256        string            `json:"replay_sha256"`
}

func computeReplaySHA256(b ReplayBundle) string {
	b.ReplaySHA256 = ""
	raw, _ := json.Marshal(b)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

// BuildAndSaveReplayBundle atomically persists a deterministic Time-Travel Incident Replay manifest
// under <stateDir>/replays/<replay_id>.replay.json for simulator reconstruction.
func BuildAndSaveReplayBundle(
	stateDir string,
	inc IncidentRecord,
	modelSHA string,
	profile SiliconProfile,
	clip *FlightClip,
) (ReplayBundle, string, error) {
	replayDir := filepath.Join(stateDir, "replays")
	if err := os.MkdirAll(replayDir, 0o755); err != nil {
		return ReplayBundle{}, "", err
	}
	ts := strings.TrimSpace(inc.CreatedAt)
	if ts == "" {
		ts = time.Now().UTC().Format(time.RFC3339)
	}
	idBase := fmt.Sprintf("rpl-%s-%d", safeName(inc.DeviceID), time.Now().UnixMilli())
	if inc.ID > 0 {
		idBase = fmt.Sprintf("rpl-%s-%d", safeName(inc.DeviceID), inc.ID)
	}
	modelURL := strings.TrimSpace(os.Getenv("MLOPS_BENCH_TWIN_URL"))
	if modelURL == "" {
		modelURL = defaultBenchTwinModelURL
	}
	bundle := ReplayBundle{
		SchemaVersion:       "1",
		ReplayID:            idBase,
		DeviceID:            inc.DeviceID,
		ModelName:           inc.ModelName,
		FromTag:             inc.FromTag,
		ToTag:               inc.ToTag,
		ModelSHA256:         modelSHA,
		TriggerReason:       inc.TriggerReason,
		RollbackMs:          inc.RollbackMs,
		KLScore:             inc.KLScore,
		TempPeakC:           inc.TempPeakC,
		MemUsedPct:          inc.MemUsedPct,
		HWClass:             profile.HWClass,
		Arch:                profile.Arch,
		BoardModel:          profile.BoardModel,
		DriverVersions:      profile.DriverVersions,
		HardwareFingerprint: profile.HardwareFingerprint,
		SimulatorModelURL:   modelURL,
		MujocoLiveURL:       "https://live.mujoco.org/?model=" + modelURL,
		IncidentTimestamp:   ts,
	}
	if clip != nil {
		bundle.FlightClipID = clip.ClipID
		bundle.FlightClipSHA256 = clip.ClipSHA256
	}
	bundle.ReplaySHA256 = computeReplaySHA256(bundle)

	outPath := filepath.Join(replayDir, safeName(bundle.ReplayID)+".replay.json")
	raw, err := json.MarshalIndent(bundle, "", "  ")
	if err != nil {
		return ReplayBundle{}, "", err
	}
	tmp := outPath + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return ReplayBundle{}, "", err
	}
	if _, err := f.Write(raw); err != nil {
		_ = f.Close()
		_ = os.Remove(tmp)
		return ReplayBundle{}, "", err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		_ = os.Remove(tmp)
		return ReplayBundle{}, "", err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmp)
		return ReplayBundle{}, "", err
	}
	if err := os.Rename(tmp, outPath); err != nil {
		_ = os.Remove(tmp)
		return ReplayBundle{}, "", err
	}
	return bundle, outPath, nil
}

// ListReplayBundles returns all saved incident replay bundles sorted by filename.
func ListReplayBundles(stateDir string) ([]ReplayBundle, error) {
	replayDir := filepath.Join(stateDir, "replays")
	entries, err := os.ReadDir(replayDir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	var names []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".replay.json") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)
	var out []ReplayBundle
	for _, name := range names {
		raw, rerr := os.ReadFile(filepath.Join(replayDir, name))
		if rerr != nil {
			continue
		}
		var b ReplayBundle
		if json.Unmarshal(raw, &b) == nil && b.ReplayID != "" {
			out = append(out, b)
		}
	}
	return out, nil
}

// UploadReplayBundle posts a saved Time-Travel Incident Replay manifest to POST /v1/replays.
// Respects optional FinOps byte accounting on metered links without blocking critical rollbacks.
func UploadReplayBundle(client *http.Client, apiURL, apiKey string, bundle ReplayBundle) error {
	if strings.TrimSpace(apiURL) == "" || strings.TrimSpace(apiKey) == "" || bundle.ReplayID == "" {
		return nil
	}
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	body, err := json.Marshal(bundle)
	if err != nil {
		return err
	}
	endpoint := strings.TrimRight(apiURL, "/") + "/replays"
	req, err := http.NewRequest("POST", endpoint, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("replay upload HTTP %d", resp.StatusCode)
	}
	if activeFinOpsMeter != nil {
		activeFinOpsMeter.RecordTransfer(int64(len(body)), 0, !IsUnmeteredNetwork("/sys/class/net"), time.Now())
	}
	return nil
}
