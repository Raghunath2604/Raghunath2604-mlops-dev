package main

import (
	"archive/tar"
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestDownloadResumableRangeAndFallback(t *testing.T) {
	payload := bytes.Repeat([]byte("MLOPS_CHUNK_DATA_"), 500)
	hits := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		w.Header().Set("ETag", `"etag-v1"`)
		rng := r.Header.Get("Range")
		if hits == 1 && rng == "" {
			// Cut response mid-stream after 1000 bytes.
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write(payload[:1000])
			if fl, ok := w.(http.Flusher); ok {
				fl.Flush()
			}
			hj, ok := w.(http.Hijacker)
			if ok {
				conn, _, err := hj.Hijack()
				if err == nil {
					_ = conn.Close()
				}
			}
			return
		}
		if strings.HasPrefix(rng, "bytes=") {
			off, _ := strconv.Atoi(strings.TrimSuffix(strings.TrimPrefix(rng, "bytes="), "-"))
			if off >= len(payload) {
				w.WriteHeader(http.StatusRequestedRangeNotSatisfiable)
				return
			}
			w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", off, len(payload)-1, len(payload)))
			w.WriteHeader(http.StatusPartialContent)
			_, _ = w.Write(payload[off:])
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload)
	}))
	defer srv.Close()

	part := filepath.Join(t.TempDir(), "model.part")
	got, _, err := DownloadResumable(srv.Client(), srv.URL+"/model", "Bearer tok", part, 4)
	if err != nil {
		t.Fatalf("DownloadResumable failed: %v", err)
	}
	if !bytes.Equal(got, payload) {
		t.Fatalf("resumed payload mismatch: got %d want %d bytes", len(got), len(payload))
	}
	if hits < 2 {
		t.Fatalf("expected Range retry after mid-stream drop, hits=%d", hits)
	}
	if _, err := os.Stat(part); !os.IsNotExist(err) {
		t.Fatalf("expected .part file cleaned up after success")
	}
}

func TestDownloadResumable416Reset(t *testing.T) {
	payload := []byte("fresh-payload-after-416")
	part := filepath.Join(t.TempDir(), "stale.part")
	_ = os.WriteFile(part, bytes.Repeat([]byte("X"), 999), 0o600)

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Range") != "" {
			w.WriteHeader(http.StatusRequestedRangeNotSatisfiable)
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload)
	}))
	defer srv.Close()

	got, _, err := DownloadResumable(srv.Client(), srv.URL+"/model", "", part, 3)
	if err != nil {
		t.Fatalf("DownloadResumable 416 failed: %v", err)
	}
	if !bytes.Equal(got, payload) {
		t.Fatalf("got %q want %q", got, payload)
	}
}

func TestCheckDiskPreflight(t *testing.T) {
	dir := t.TempDir()
	if err := CheckDiskPreflight(dir, 1024, 2.5, 16); err != nil {
		t.Fatalf("expected small artifact to pass disk preflight: %v", err)
	}
	// Require 100 PiB to guarantee deterministic failure without mocking syscalls.
	if err := CheckDiskPreflight(dir, 100*1024*1024*1024*1024, 2.5, 16); err == nil {
		t.Fatal("expected absurd artifact size to fail disk preflight")
	}
}

func TestIsWithinMaintenanceWindow(t *testing.T) {
	// Sunday 2027-01-03 02:30 UTC
	sun0230 := time.Date(2027, 1, 3, 2, 30, 0, 0, time.UTC)
	ok, _, err := IsWithinMaintenanceWindow(sun0230, "Sun 02:00-04:00", "UTC")
	if err != nil || !ok {
		t.Fatalf("expected Sun 02:30 inside Sun 02:00-04:00, ok=%v err=%v", ok, err)
	}
	ok, _, err = IsWithinMaintenanceWindow(sun0230, "Sun 05:00-06:00", "UTC")
	if err != nil || ok {
		t.Fatalf("expected Sun 02:30 outside Sun 05:00-06:00, ok=%v err=%v", ok, err)
	}
	// Asia/Kolkata is UTC+05:30 -> Sun 02:30 UTC = Sun 08:00 IST
	ok, _, err = IsWithinMaintenanceWindow(sun0230, "Sun 07:30-09:00", "Asia/Kolkata")
	if err != nil || !ok {
		t.Fatalf("expected 08:00 IST inside Sun 07:30-09:00 IST, ok=%v err=%v", ok, err)
	}
	// Overnight wrap: Mon 02:00 belongs to Sun 22:00-04:00 window
	mon0200 := time.Date(2027, 1, 4, 2, 0, 0, 0, time.UTC)
	ok, _, err = IsWithinMaintenanceWindow(mon0200, "Sun 22:00-04:00", "UTC")
	if err != nil || !ok {
		t.Fatalf("expected Mon 02:00 inside Sun 22:00-04:00 overnight window, ok=%v err=%v", ok, err)
	}
	ok, _, err = IsWithinMaintenanceWindow(mon0200, "Tue 22:00-04:00", "UTC")
	if err != nil || ok {
		t.Fatalf("expected Mon 02:00 outside Tue 22:00-04:00 overnight window, ok=%v err=%v", ok, err)
	}
}

func makeSignedManifest(t *testing.T, modelName, tag string, data []byte) (ArtifactManifest, string) {
	t.Helper()
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	sum := sha256.Sum256(data)
	shaHex := hex.EncodeToString(sum[:])
	msg := CanonicalArtifactMessage(modelName, tag, "all", shaHex, int64(len(data)))
	sig := ed25519.Sign(priv, msg)
	return ArtifactManifest{
		ModelName: modelName,
		Tag:       tag,
		Variant:   "all",
		Format:    "onnx",
		SHA256:    shaHex,
		SizeBytes: int64(len(data)),
		Signature: base64.StdEncoding.EncodeToString(sig),
	}, hex.EncodeToString(pub)
}

func TestApplyAirgapBundleTarAndTamperReject(t *testing.T) {
	stateDir := t.TempDir()
	slots, err := NewSlotManager(stateDir)
	if err != nil {
		t.Fatalf("NewSlotManager: %v", err)
	}
	modelBytes := []byte("ONNX_AIRGAP_SIGNED_PAYLOAD_V1")
	man, pubHex := makeSignedManifest(t, "factory-cam", "v1.0", modelBytes)
	bmBytes, _ := json.Marshal(airgapBundleManifest{ArtifactManifest: man, ArtifactFile: "model.onnx"})

	tarPath := filepath.Join(t.TempDir(), "bundle.tar")
	tf, _ := os.Create(tarPath)
	tw := tar.NewWriter(tf)
	_ = tw.WriteHeader(&tar.Header{Name: "manifest.json", Mode: 0o644, Size: int64(len(bmBytes))})
	_, _ = tw.Write(bmBytes)
	_ = tw.WriteHeader(&tar.Header{Name: "model.onnx", Mode: 0o644, Size: int64(len(modelBytes))})
	_, _ = tw.Write(modelBytes)
	_ = tw.Close()
	_ = tf.Close()

	sm, err := ApplyAirgapBundle(tarPath, slots, pubHex, "", 5*time.Second)
	if err != nil {
		t.Fatalf("ApplyAirgapBundle valid tar failed: %v", err)
	}
	if sm.ActiveTag != "v1.0" || sm.ActiveSlot != "A" {
		t.Fatalf("unexpected slot state: %+v", sm)
	}

	// Tampered path traversal entry must be rejected.
	badTar := filepath.Join(t.TempDir(), "bad.tar")
	bf, _ := os.Create(badTar)
	bw := tar.NewWriter(bf)
	_ = bw.WriteHeader(&tar.Header{Name: "../../evil.onnx", Mode: 0o644, Size: 3})
	_, _ = bw.Write([]byte("bad"))
	_ = bw.Close()
	_ = bf.Close()
	if _, err := ApplyAirgapBundle(badTar, slots, pubHex, "", 5*time.Second); err == nil {
		t.Fatal("expected traversal tar entry to be rejected")
	}
}

func TestRunHealthHookPassAndFail(t *testing.T) {
	if runtime.GOOS == "windows" {
		if err := RunHealthHook("cmd /c exit 0", 5*time.Second, map[string]string{"MLOPS_MODEL_TAG": "v1"}); err != nil {
			t.Fatalf("expected exit 0 hook to pass: %v", err)
		}
		if err := RunHealthHook("cmd /c exit 2", 5*time.Second, nil); err == nil {
			t.Fatal("expected exit 2 hook to fail")
		}
		return
	}
	if err := RunHealthHook("true", 5*time.Second, map[string]string{"MLOPS_MODEL_TAG": "v1"}); err != nil {
		t.Fatalf("expected true hook to pass: %v", err)
	}
	if err := RunHealthHook("false", 5*time.Second, nil); err == nil {
		t.Fatal("expected false hook to fail")
	}
}

func TestDiffPeripherals(t *testing.T) {
	before := []string{"/dev/video0", "/dev/video1", "/sys/class/net/can0", "/dev/i2c-1"}
	after := []string{"/dev/video0", "/dev/i2c-1"}
	lost := DiffPeripherals(before, after)
	want := []string{"/dev/video1", "/sys/class/net/can0"}
	if len(lost) != len(want) || lost[0] != want[0] || lost[1] != want[1] {
		t.Fatalf("DiffPeripherals got %v want %v", lost, want)
	}
}

func TestTryDownloadFromLANPeersTrustsSHAOnly(t *testing.T) {
	goodBytes := []byte("LAN_VERIFIED_ONNX_MODEL_BYTES")
	goodSum := sha256.Sum256(goodBytes)
	goodHex := hex.EncodeToString(goodSum[:])

	badPeer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("TAMPERED_LAN_BYTES"))
	}))
	defer badPeer.Close()

	goodPeer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write(goodBytes)
	}))
	defer goodPeer.Close()

	got, src, err := TryDownloadFromLANPeers(badPeer.Client(), []string{badPeer.URL, goodPeer.URL}, "cam", "v1", goodHex)
	if err != nil {
		t.Fatalf("expected fallback to valid LAN peer: %v", err)
	}
	if src != goodPeer.URL || !bytes.Equal(got, goodBytes) {
		t.Fatalf("unexpected LAN pull result src=%s len=%d", src, len(got))
	}
	if _, _, err := TryDownloadFromLANPeers(goodPeer.Client(), []string{goodPeer.URL}, "cam", "v1", ""); err == nil {
		t.Fatal("expected LAN peer pull without expected SHA-256 to be refused")
	}
}

func TestChaosTruncatedAndCorruptOTAAndIsolatedStateDir(t *testing.T) {
	stateDir := t.TempDir()
	slots, err := NewSlotManager(stateDir)
	if err != nil {
		t.Fatalf("NewSlotManager: %v", err)
	}
	st, err := OpenStore(stateDir)
	if err != nil {
		t.Fatalf("OpenStore: %v", err)
	}
	defer st.Close()
	vcs, err := OpenVersionCounterStore(stateDir)
	if err != nil {
		t.Fatalf("OpenVersionCounterStore: %v", err)
	}
	if err := vcs.CheckAndAdvance("cam", 1, false); err != nil {
		t.Fatalf("counter advance: %v", err)
	}

	// Activate known-good Slot A first.
	goodBytes := []byte("KNOWN_GOOD_MODEL_V1")
	man, pubHex := makeSignedManifest(t, "cam", "v1", goodBytes)
	if _, err := slots.StageAndActivate(man, goodBytes, pubHex); err != nil {
		t.Fatalf("initial activate: %v", err)
	}

	// Chaos 1: corrupt BSDIFF40 header must fail without touching Slot A.
	if _, err := ApplyBSDiff4Patch(goodBytes, []byte("BSDIFF40truncated")); err == nil {
		t.Fatal("expected corrupt BSDIFF40 patch to fail")
	}
	// Chaos 2: tampered payload signature must be rejected without touching Slot A.
	badMan := man
	badMan.Tag = "v2"
	if _, err := slots.StageAndActivate(badMan, []byte("CORRUPT_PAYLOAD"), pubHex); err == nil {
		t.Fatal("expected tampered OTA to fail")
	}
	if got := slots.LoadManifest("cam").ActiveTag; got != "v1" {
		t.Fatalf("Slot A should stay untouched at v1, got %q", got)
	}
	// Verify state isolation under stateDir (compatible with read-only / rootfs).
	for _, rel := range []string{"models", "anti_rollback_counters.json"} {
		if _, err := os.Stat(filepath.Join(stateDir, rel)); err != nil {
			t.Fatalf("expected isolated state artifact %s under stateDir: %v", rel, err)
		}
	}
}
