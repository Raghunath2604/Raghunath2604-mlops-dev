package main

import (
	"archive/tar"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestExecutionGovernorThermalBatteryCPU(t *testing.T) {
	cfg := DefaultGovernorConfig()

	// 1. Hot SoC (>= 70C) must defer.
	hot := HardwareHealthSnapshot{TempPeakC: 74.2, CPUUsedPct: 30}
	if d := EvaluateExecutionGovernor(hot, DevicePowerState{HasBatteryInfo: false}, cfg); d.Allowed || !strings.Contains(strings.Join(d.Reasons, ","), "deferred_thermal") {
		t.Fatalf("expected thermal deferral, got %+v", d)
	}

	// 2. Low battery discharging (< 25%) must defer.
	cool := HardwareHealthSnapshot{TempPeakC: 52.0, CPUUsedPct: 20}
	lowBat := DevicePowerState{HasBatteryInfo: true, BatteryPct: 18, Charging: false, Docked: false}
	if d := EvaluateExecutionGovernor(cool, lowBat, cfg); d.Allowed || !strings.Contains(strings.Join(d.Reasons, ","), "deferred_battery") {
		t.Fatalf("expected battery deferral, got %+v", d)
	}

	// 3. Docked / charging overrides low battery.
	docked := DevicePowerState{HasBatteryInfo: true, BatteryPct: 18, Charging: true, Docked: true}
	if d := EvaluateExecutionGovernor(cool, docked, cfg); !d.Allowed {
		t.Fatalf("expected proceed when docked/charging, got %+v", d)
	}

	// 4. High CPU load (>= 85%) must defer.
	busy := HardwareHealthSnapshot{TempPeakC: 55.0, CPUUsedPct: 91.5}
	if d := EvaluateExecutionGovernor(busy, DevicePowerState{HasBatteryInfo: false}, cfg); d.Allowed || !strings.Contains(strings.Join(d.Reasons, ","), "deferred_cpu_load") {
		t.Fatalf("expected cpu deferral, got %+v", d)
	}

	// 5. Missing sysfs power_supply must NOT fabricate 100% battery.
	emptyDir := filepath.Join(t.TempDir(), "no-power-supply")
	ps := ReadPowerState(emptyDir)
	if ps.HasBatteryInfo {
		t.Fatalf("expected HasBatteryInfo=false on missing sysfs, got %+v", ps)
	}

	// 6. Real synthetic Linux power_supply tree parsed accurately.
	psDir := t.TempDir()
	bat := filepath.Join(psDir, "BAT0")
	if err := os.MkdirAll(bat, 0o755); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(bat, "type"), []byte("Battery\n"), 0o644)
	_ = os.WriteFile(filepath.Join(bat, "capacity"), []byte("22\n"), 0o644)
	_ = os.WriteFile(filepath.Join(bat, "status"), []byte("Discharging\n"), 0o644)
	parsed := ReadPowerState(psDir)
	if !parsed.HasBatteryInfo || parsed.BatteryPct != 22 || parsed.Charging {
		t.Fatalf("unexpected parsed power state: %+v", parsed)
	}
}

func TestSwarmLeaderElectionAndVerifiedLANPull(t *testing.T) {
	now := time.Now()
	peers := []SwarmPeer{
		{DeviceID: "node-03", LastSeen: now},
		{DeviceID: "node-01", LastSeen: now.Add(-60 * time.Second)}, // stale, ignored
		{DeviceID: "node-02", LastSeen: now},
	}
	leader, isLeader := ElectSwarmLeader("node-04", peers, now, 30*time.Second)
	if leader != "node-02" || isLeader {
		t.Fatalf("expected node-02 leader, got %s (isLeader=%v)", leader, isLeader)
	}
	leader2, isLeader2 := ElectSwarmLeader("node-00", peers, now, 30*time.Second)
	if leader2 != "node-00" || !isLeader2 {
		t.Fatalf("expected node-00 self leader, got %s (isLeader=%v)", leader2, isLeader2)
	}

	// Start real HTTP LAN peer cache server on loopback.
	srv, err := NewSwarmLANServer(t.TempDir(), "leader-01", "lan-psk-test", 64)
	if err != nil {
		t.Fatal(err)
	}
	addr, err := srv.Start("127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer srv.Stop()

	payload := []byte("real-model-onnx-binary-payload-v1")
	digest, err := srv.StoreVerified("defect", "v1.0", payload)
	if err != nil {
		t.Fatal(err)
	}

	// Authenticate beacon with PSK and reject forged beacon.
	port := 0
	if idx := strings.LastIndex(addr, ":"); idx >= 0 {
		for _, ch := range addr[idx+1:] {
			port = port*10 + int(ch-'0')
		}
	}
	rawBeacon, err := srv.BuildSignedBeacon(port, now)
	if err != nil {
		t.Fatal(err)
	}
	follower, err := NewSwarmLANServer(t.TempDir(), "follower-02", "lan-psk-test", 64)
	if err != nil {
		t.Fatal(err)
	}
	if err := follower.RecordBeacon(rawBeacon, "127.0.0.1", now); err != nil {
		t.Fatalf("valid beacon rejected: %v", err)
	}
	forged := []byte(`{"device_id":"evil","port":8473,"sha256s":[],"ts":1,"hmac":"deadbeef"}`)
	if err := follower.RecordBeacon(forged, "127.0.0.1", now); err == nil {
		t.Fatalf("expected forged PSK beacon rejection")
	}

	// Pull verified bytes from leader over HTTP.
	got, fromPeer, err := TryPullFromSwarmBySHA256(&http.Client{Timeout: 5 * time.Second}, follower.ActivePeers(now, 30*time.Second), digest)
	if err != nil {
		t.Fatalf("swarm pull failed: %v", err)
	}
	if fromPeer != "leader-01" || string(got) != string(payload) {
		t.Fatalf("unexpected pull result peer=%s payload=%q", fromPeer, string(got))
	}

	// Tampered expectation must fail digest verification.
	badSHA := strings.Repeat("a", 64)
	peerWithBad := []SwarmPeer{{DeviceID: "leader-01", BaseURL: "http://" + addr, SHA256s: []string{badSHA}, LastSeen: now}}
	if _, _, err := TryPullFromSwarmBySHA256(&http.Client{Timeout: 5 * time.Second}, peerWithBad, badSHA); err == nil {
		t.Fatalf("expected error on missing/mismatched digest")
	}
}

func writeTestMLOPSBundle(t *testing.T, outPath string, m ArtifactManifest, payload []byte) {
	t.Helper()
	f, err := os.Create(outPath)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	tw := tar.NewWriter(f)
	defer tw.Close()

	bm := airgapBundleManifest{ArtifactManifest: m, ArtifactFile: "model.bin"}
	mRaw, _ := json.Marshal(bm)
	_ = tw.WriteHeader(&tar.Header{Name: "manifest.json", Mode: 0o644, Size: int64(len(mRaw))})
	_, _ = tw.Write(mRaw)
	_ = tw.WriteHeader(&tar.Header{Name: "model.bin", Mode: 0o644, Size: int64(len(payload))})
	_, _ = tw.Write(payload)
}

func TestUSBSneakernetMLOPSBundleAndSignedReceipt(t *testing.T) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	devPub, devPriv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	pubHex := hex.EncodeToString(pub)

	stateDir := t.TempDir()
	usbDir := t.TempDir()
	slots, err := NewSlotManager(stateDir)
	if err != nil {
		t.Fatal(err)
	}

	payload := []byte("signed-airgap-onnx-weights-v2")
	sum := sha256.Sum256(payload)
	shaHex := hex.EncodeToString(sum[:])
	msg := CanonicalArtifactMessage("vision", "v2.0", "all", shaHex, int64(len(payload)))
	sig := base64.StdEncoding.EncodeToString(ed25519.Sign(priv, msg))
	manifest := ArtifactManifest{
		ModelName: "vision",
		Tag:       "v2.0",
		Variant:   "all",
		Format:    "onnx",
		SHA256:    shaHex,
		SizeBytes: int64(len(payload)),
		Signature: sig,
	}

	// 1. Valid signed .mlops bundle applies atomically and writes signed receipt.
	writeTestMLOPSBundle(t, filepath.Join(usbDir, "01_vision_v2.mlops"), manifest, payload)

	// 2. Tampered .mlops bundle must be rejected and still produce a rejected receipt.
	writeTestMLOPSBundle(t, filepath.Join(usbDir, "02_tampered.mlops"), manifest, []byte("evil-tampered-bytes"))

	prof := SiliconProfile{HWClass: "jetson_orin", Arch: runtime.GOARCH}
	receipts, err := SyncUSBMount(usbDir, stateDir, "dev-airgap-01", pubHex, devPriv, slots, prof, "", 5*time.Second)
	if err != nil {
		t.Fatalf("SyncUSBMount failed: %v", err)
	}
	if len(receipts) != 2 {
		t.Fatalf("expected 2 receipts, got %d", len(receipts))
	}
	if receipts[0].Status != "applied" || receipts[0].ActiveTag != "v2.0" {
		t.Fatalf("expected first bundle applied, got %+v", receipts[0])
	}
	if receipts[1].Status != "rejected" {
		t.Fatalf("expected second bundle rejected, got %+v", receipts[1])
	}

	// Verify receipt hash + Ed25519 device signature independently.
	rawSig, err := base64.StdEncoding.DecodeString(receipts[0].DeviceSignatureEd25519)
	if err != nil || !ed25519.Verify(devPub, canonicalReceiptBytes(receipts[0]), rawSig) {
		t.Fatalf("device receipt signature verification failed")
	}
	rSum := sha256.Sum256(canonicalReceiptBytes(receipts[0]))
	if hex.EncodeToString(rSum[:]) != receipts[0].ReceiptSHA256 {
		t.Fatalf("receipt SHA-256 mismatch")
	}

	// Verify files were actually fsync-written to <usbDir>/receipts/.
	files, _ := os.ReadDir(filepath.Join(usbDir, "receipts"))
	if len(files) != 2 {
		t.Fatalf("expected 2 receipt files on USB mount, got %d", len(files))
	}

	// Idempotent rescan: already-applied bundle 01 must NOT be re-applied.
	again, err := SyncUSBMount(usbDir, stateDir, "dev-airgap-01", pubHex, devPriv, slots, prof, "", 5*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	if len(again) != 1 || again[0].BundleName != "02_tampered.mlops" {
		t.Fatalf("expected idempotent skip of applied bundle, got %+v", again)
	}
}

func TestRescueAllowlistAndHashChainAudit(t *testing.T) {
	logDir := t.TempDir()
	alog, err := OpenRescueAuditLog(logDir)
	if err != nil {
		t.Fatal(err)
	}

	future := time.Now().UTC().Add(5 * time.Minute).Format(time.RFC3339)

	// 1. Disabled by default must reject.
	r0 := ExecuteRescueCommand(RescueCommand{SessionID: "s1", CommandID: "c0", Actor: "ops", Argv: []string{"date"}, ExpiresAt: future}, "dev-1", "readonly", false, alog)
	if !r0.Rejected || r0.Reason != "rescue_shell_disabled" {
		t.Fatalf("expected disabled rejection, got %+v", r0)
	}

	// 2. Destructive commands blocked in readonly mode.
	for _, blocked := range [][]string{{"rm", "-rf", "/"}, {"sh", "-c", "id"}, {"curl", "https://evil.example"}, {"systemctl", "restart", "nginx"}, {"cat", "/etc/shadow"}} {
		r := ExecuteRescueCommand(RescueCommand{SessionID: "s1", CommandID: "cb", Actor: "ops", Argv: blocked, ExpiresAt: future}, "dev-1", "readonly", true, alog)
		if !r.Rejected {
			t.Fatalf("expected command %v blocked in readonly mode, got %+v", blocked, r)
		}
	}

	// 3. Expired session must reject.
	past := time.Now().UTC().Add(-2 * time.Minute).Format(time.RFC3339)
	rexp := ExecuteRescueCommand(RescueCommand{SessionID: "s1", CommandID: "ce", Actor: "ops", Argv: []string{"date"}, ExpiresAt: past}, "dev-1", "readonly", true, alog)
	if !rexp.Rejected {
		t.Fatalf("expected expired TTL rejection, got %+v", rexp)
	}

	// 4. Verify append-only SHA-256 hash chain integrity across all recorded entries.
	raw, err := os.ReadFile(filepath.Join(logDir, "rescue_audit.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	if len(lines) < 7 {
		t.Fatalf("expected >=7 audit entries, got %d", len(lines))
	}
	prev := strings.Repeat("0", 64)
	for i, line := range lines {
		var e RescueAuditEntry
		if err := json.Unmarshal([]byte(line), &e); err != nil {
			t.Fatalf("bad audit json line %d: %v", i, err)
		}
		if e.PrevHash != prev {
			t.Fatalf("hash chain broken at seq %d", e.Seq)
		}
		if computeRescueEntryHash(e) != e.EntryHash {
			t.Fatalf("entry hash mismatch at seq %d", e.Seq)
		}
		prev = e.EntryHash
	}
}
