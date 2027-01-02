package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	defaultSwarmListen  = ":8473"
	defaultSwarmUDPAddr = "239.255.77.1:8474"
	defaultSwarmMaxMB   = int64(1024)
	swarmPeerTTL        = 30 * time.Second
)

// SwarmPeer represents a discovered peer running mlops-agent on the local factory/warehouse LAN.
type SwarmPeer struct {
	DeviceID string    `json:"device_id"`
	BaseURL  string    `json:"base_url"`
	SHA256s  []string  `json:"sha256s,omitempty"`
	LastSeen time.Time `json:"last_seen"`
}

func (p SwarmPeer) HasArtifact(wantSHA string) bool {
	want := strings.ToLower(strings.TrimSpace(wantSHA))
	if want == "" {
		return false
	}
	for _, s := range p.SHA256s {
		if strings.EqualFold(strings.TrimSpace(s), want) {
			return true
		}
	}
	return false
}

// SwarmBeacon is broadcast over UDP multicast/subnet so peers discover one another with zero mDNS daemon.
type SwarmBeacon struct {
	DeviceID string   `json:"device_id"`
	Port     int      `json:"port"`
	SHA256s  []string `json:"sha256s,omitempty"`
	TS       int64    `json:"ts"`
	HMAC     string   `json:"hmac,omitempty"`
}

func computeBeaconHMAC(b SwarmBeacon, psk string) string {
	mac := hmac.New(sha256.New, []byte(psk))
	sorted := append([]string(nil), b.SHA256s...)
	sort.Strings(sorted)
	_, _ = mac.Write([]byte(fmt.Sprintf("%s|%d|%d|%s", b.DeviceID, b.Port, b.TS, strings.Join(sorted, ","))))
	return hex.EncodeToString(mac.Sum(nil))
}

func isHexSHA256(s string) bool {
	if len(s) != 64 {
		return false
	}
	for _, c := range s {
		if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')) {
			return false
		}
	}
	return true
}

// ElectSwarmLeader deterministically elects the lowest healthy DeviceID among peers active within TTL.
// If any peer already holds sha256Hex, callers should pull from that peer first before touching WAN.
func ElectSwarmLeader(selfID string, peers []SwarmPeer, now time.Time, ttl time.Duration) (leaderID string, isLeader bool) {
	if ttl <= 0 {
		ttl = swarmPeerTTL
	}
	leader := strings.TrimSpace(selfID)
	for _, p := range peers {
		if strings.TrimSpace(p.DeviceID) == "" {
			continue
		}
		if now.Sub(p.LastSeen) > ttl {
			continue
		}
		if leader == "" || p.DeviceID < leader {
			leader = p.DeviceID
		}
	}
	return leader, leader == strings.TrimSpace(selfID)
}

// SwarmLANServer serves verified content-addressed artifacts over a local factory/warehouse subnet
// and tracks discovered peers via zero-config UDP beacons. Every pulled byte is SHA-256 verified.
type SwarmLANServer struct {
	mu       sync.RWMutex
	cacheDir string
	maxBytes int64
	deviceID string
	psk      string
	server   *http.Server
	ln       net.Listener
	peers    map[string]SwarmPeer
	aliases  map[string]string // "name/tag" -> sha256
}

// NewSwarmLANServer creates a LAN cache server storing content-addressed blobs under <stateDir>/lan_cache.
func NewSwarmLANServer(stateDir, deviceID, psk string, maxMB int64) (*SwarmLANServer, error) {
	if maxMB <= 0 {
		maxMB = defaultSwarmMaxMB
	}
	dir := filepath.Join(stateDir, "lan_cache")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("init swarm cache %s: %w", dir, err)
	}
	s := &SwarmLANServer{
		cacheDir: dir,
		maxBytes: maxMB * 1024 * 1024,
		deviceID: strings.TrimSpace(deviceID),
		psk:      strings.TrimSpace(psk),
		peers:    map[string]SwarmPeer{},
		aliases:  map[string]string{},
	}
	return s, nil
}

// Start binds the HTTP peer cache endpoint and returns the bound listen address.
func (s *SwarmLANServer) Start(listenAddr string) (string, error) {
	if strings.TrimSpace(listenAddr) == "" {
		listenAddr = defaultSwarmListen
	}
	ln, err := net.Listen("tcp", listenAddr)
	if err != nil {
		return "", err
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":    "ok",
			"device_id": s.deviceID,
			"sha256s":   s.CachedDigests(),
		})
	})
	mux.HandleFunc("/models/", s.handleModelGet)

	srv := &http.Server{
		Handler:      mux,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  30 * time.Second,
	}
	s.mu.Lock()
	s.ln = ln
	s.server = srv
	s.mu.Unlock()

	go func() {
		_ = srv.Serve(ln)
	}()
	return ln.Addr().String(), nil
}

// Stop gracefully closes the HTTP peer cache listener.
func (s *SwarmLANServer) Stop() {
	s.mu.Lock()
	srv := s.server
	s.server = nil
	s.mu.Unlock()
	if srv != nil {
		_ = srv.Close()
	}
}

func (s *SwarmLANServer) handleModelGet(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	rel := strings.TrimPrefix(r.URL.Path, "/models/")
	rel = strings.Trim(rel, "/")
	if rel == "" || strings.Contains(rel, "..") {
		http.Error(w, "invalid artifact path", http.StatusBadRequest)
		return
	}

	var sha string
	if isHexSHA256(rel) {
		sha = strings.ToLower(rel)
	} else {
		s.mu.RLock()
		sha = s.aliases[rel]
		s.mu.RUnlock()
	}
	if !isHexSHA256(sha) {
		http.NotFound(w, r)
		return
	}
	blobPath := filepath.Join(s.cacheDir, sha+".blob")
	data, err := os.ReadFile(blobPath)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	sum := sha256.Sum256(data)
	if !strings.EqualFold(hex.EncodeToString(sum[:]), sha) {
		_ = os.Remove(blobPath)
		http.Error(w, "cached artifact integrity failure", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("X-MLOps-SHA256", sha)
	w.Header().Set("Content-Length", fmt.Sprintf("%d", len(data)))
	if r.Method == http.MethodHead {
		return
	}
	_, _ = w.Write(data)
}

// StoreVerified caches data strictly under its computed SHA-256 digest and records optional name/tag alias.
func (s *SwarmLANServer) StoreVerified(modelName, tag string, data []byte) (string, error) {
	if len(data) == 0 {
		return "", errors.New("refusing to cache empty artifact")
	}
	if int64(len(data)) > s.maxBytes || int64(len(data)) > maxAirgapFileBytes {
		return "", fmt.Errorf("artifact exceeds LAN cache size cap (%d bytes)", len(data))
	}
	sum := sha256.Sum256(data)
	sha := hex.EncodeToString(sum[:])

	s.mu.Lock()
	defer s.mu.Unlock()
	s.evictIfNeededLocked(int64(len(data)))

	finalPath := filepath.Join(s.cacheDir, sha+".blob")
	tmpPath := finalPath + ".tmp"
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return "", err
	}
	if _, err := f.Write(data); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := os.Rename(tmpPath, finalPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	if modelName != "" && tag != "" {
		s.aliases[modelName+"/"+tag] = sha
	}
	return sha, nil
}

func (s *SwarmLANServer) evictIfNeededLocked(incoming int64) {
	entries, err := os.ReadDir(s.cacheDir)
	if err != nil {
		return
	}
	type blobInfo struct {
		path string
		size int64
		mod  time.Time
	}
	var blobs []blobInfo
	var total int64
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".blob") {
			continue
		}
		fi, ferr := e.Info()
		if ferr != nil {
			continue
		}
		total += fi.Size()
		blobs = append(blobs, blobInfo{path: filepath.Join(s.cacheDir, e.Name()), size: fi.Size(), mod: fi.ModTime()})
	}
	if total+incoming <= s.maxBytes {
		return
	}
	sort.Slice(blobs, func(i, j int) bool { return blobs[i].mod.Before(blobs[j].mod) })
	for _, b := range blobs {
		if total+incoming <= s.maxBytes {
			break
		}
		_ = os.Remove(b.path)
		total -= b.size
	}
}

// CachedDigests returns SHA-256 hex digests currently held locally.
func (s *SwarmLANServer) CachedDigests() []string {
	entries, err := os.ReadDir(s.cacheDir)
	if err != nil {
		return nil
	}
	var out []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".blob") {
			h := strings.TrimSuffix(e.Name(), ".blob")
			if isHexSHA256(h) {
				out = append(out, strings.ToLower(h))
			}
		}
	}
	sort.Strings(out)
	return out
}

// RecordBeacon authenticates (when PSK configured) and stores a peer's LAN beacon.
func (s *SwarmLANServer) RecordBeacon(raw []byte, srcIP string, now time.Time) error {
	var b SwarmBeacon
	if err := json.Unmarshal(raw, &b); err != nil {
		return err
	}
	if b.DeviceID == "" || b.DeviceID == s.deviceID || b.Port <= 0 || b.Port > 65535 {
		return nil
	}
	if s.psk != "" {
		want := computeBeaconHMAC(b, s.psk)
		if !hmac.Equal([]byte(strings.ToLower(b.HMAC)), []byte(strings.ToLower(want))) {
			return errors.New("rejected swarm beacon with invalid HMAC")
		}
	}
	baseURL := fmt.Sprintf("http://%s:%d", srcIP, b.Port)
	s.mu.Lock()
	s.peers[b.DeviceID] = SwarmPeer{
		DeviceID: b.DeviceID,
		BaseURL:  baseURL,
		SHA256s:  b.SHA256s,
		LastSeen: now,
	}
	s.mu.Unlock()
	return nil
}

// ActivePeers returns healthy peers seen within ttl.
func (s *SwarmLANServer) ActivePeers(now time.Time, ttl time.Duration) []SwarmPeer {
	if ttl <= 0 {
		ttl = swarmPeerTTL
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	var out []SwarmPeer
	for _, p := range s.peers {
		if now.Sub(p.LastSeen) <= ttl {
			out = append(out, p)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].DeviceID < out[j].DeviceID })
	return out
}

// TryPullFromSwarmBySHA256 pulls an artifact from any healthy LAN peer advertising sha256Hex
// and strictly validates content digest before returning bytes.
func TryPullFromSwarmBySHA256(client *http.Client, peers []SwarmPeer, sha256Hex string) ([]byte, string, error) {
	want := strings.ToLower(strings.TrimSpace(sha256Hex))
	if !isHexSHA256(want) {
		return nil, "", errors.New("invalid expected sha256 for swarm pull")
	}
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	var lastErr error
	for _, p := range peers {
		if !p.HasArtifact(want) || p.BaseURL == "" {
			continue
		}
		target := strings.TrimRight(p.BaseURL, "/") + "/models/" + want
		resp, err := client.Get(target)
		if err != nil {
			lastErr = err
			continue
		}
		if resp.StatusCode != http.StatusOK {
			resp.Body.Close()
			lastErr = fmt.Errorf("swarm peer %s HTTP %d", p.DeviceID, resp.StatusCode)
			continue
		}
		data, rerr := io.ReadAll(io.LimitReader(resp.Body, maxAirgapFileBytes+1))
		resp.Body.Close()
		if rerr != nil {
			lastErr = rerr
			continue
		}
		if len(data) > maxAirgapFileBytes {
			lastErr = fmt.Errorf("swarm peer %s exceeded size cap", p.DeviceID)
			continue
		}
		sum := sha256.Sum256(data)
		got := hex.EncodeToString(sum[:])
		if !strings.EqualFold(got, want) {
			lastErr = fmt.Errorf("swarm peer %s digest mismatch (got %s want %s)", p.DeviceID, got, want)
			continue
		}
		return data, p.DeviceID, nil
	}
	if lastErr == nil {
		lastErr = errors.New("no swarm peer advertises requested sha256")
	}
	return nil, "", lastErr
}

// BuildSignedBeacon produces a JSON beacon frame optionally signed with PSK.
func (s *SwarmLANServer) BuildSignedBeacon(httpPort int, now time.Time) ([]byte, error) {
	b := SwarmBeacon{
		DeviceID: s.deviceID,
		Port:     httpPort,
		SHA256s:  s.CachedDigests(),
		TS:       now.Unix(),
	}
	if s.psk != "" {
		b.HMAC = computeBeaconHMAC(b, s.psk)
	}
	return json.Marshal(b)
}

// StartUDPBeaconLoop broadcasts signed LAN beacons and listens for sibling peers over UDP.
// Exits cleanly when ctx is cancelled; gracefully logs and returns if the host disallows UDP multicast/broadcast.
func (s *SwarmLANServer) StartUDPBeaconLoop(ctx context.Context, udpAddr string, httpPort int, interval time.Duration) error {
	if strings.TrimSpace(udpAddr) == "" {
		udpAddr = defaultSwarmUDPAddr
	}
	if interval <= 0 {
		interval = 10 * time.Second
	}
	raddr, err := net.ResolveUDPAddr("udp4", udpAddr)
	if err != nil {
		return err
	}
	var recvConn *net.UDPConn
	if raddr.IP != nil && raddr.IP.IsMulticast() {
		recvConn, err = net.ListenMulticastUDP("udp4", nil, raddr)
	} else {
		recvConn, err = net.ListenUDP("udp4", raddr)
	}
	if err != nil {
		return err
	}
	sendConn, serr := net.DialUDP("udp4", nil, raddr)
	if serr != nil {
		_ = recvConn.Close()
		return serr
	}

	// Receiver goroutine
	go func() {
		defer recvConn.Close()
		buf := make([]byte, 4096)
		for {
			_ = recvConn.SetReadDeadline(time.Now().Add(2 * time.Second))
			n, src, rerr := recvConn.ReadFromUDP(buf)
			if rerr != nil {
				select {
				case <-ctx.Done():
					return
				default:
					continue
				}
			}
			if n > 0 && src != nil {
				_ = s.RecordBeacon(buf[:n], src.IP.String(), time.Now())
			}
		}
	}()

	// Broadcaster goroutine
	go func() {
		defer sendConn.Close()
		send := func() {
			if frame, berr := s.BuildSignedBeacon(httpPort, time.Now()); berr == nil {
				_, _ = sendConn.Write(frame)
			}
		}
		send()
		tk := time.NewTicker(interval)
		defer tk.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-tk.C:
				send()
			}
		}
	}()
	return nil
}
