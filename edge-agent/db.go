package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

const (
	defaultMaxEvents           = 5000
	defaultMaxHardExamples     = 2000
	defaultMaxHardExampleBytes = int64(500 * 1024 * 1024) // 500 MB local ring buffer cap
	defaultMaxIncidents        = 500
)

// Store wraps a SQLite database configured in WAL mode with bounded ring buffers
// to guarantee zero flash exhaustion across long air-gapped blackouts.
type Store struct {
	db                  *sql.DB
	maxEvents           int
	maxHardExamples     int
	maxHardExampleBytes int64
	maxIncidents        int
}

// StoredEvent represents an offline telemetry or heartbeat event queued for sync.
type StoredEvent struct {
	ID        int
	Type      string
	Payload   string
	CreatedAt time.Time
}

// HardExampleRecord represents an anomalous edge sample captured locally when drift spikes.
type HardExampleRecord struct {
	ID         int     `json:"id"`
	DeviceID   string  `json:"device_id"`
	ModelName  string  `json:"model_name"`
	ModelTag   string  `json:"model_tag"`
	PHash      string  `json:"phash"`
	KLScore    float64 `json:"kl_score"`
	Confidence float64 `json:"confidence"`
	Metadata   string  `json:"metadata"`
	SampleB64  string  `json:"sample_b64,omitempty"`
	CreatedAt  string  `json:"created_at"`
}

// IncidentRecord captures a deterministic rollback event for control-plane SLM post-mortem analysis.
type IncidentRecord struct {
	ID            int     `json:"id"`
	DeviceID      string  `json:"device_id"`
	ModelName     string  `json:"model_name"`
	FromTag       string  `json:"from_tag"`
	ToTag         string  `json:"to_tag"`
	TriggerReason string  `json:"trigger_reason"`
	RollbackMs    float64 `json:"rollback_ms"`
	KLScore       float64 `json:"kl_score"`
	TempPeakC     float64 `json:"temp_peak_c"`
	MemUsedPct    float64 `json:"mem_used_pct"`
	CreatedAt     string  `json:"created_at"`
}

var store *Store

// OpenStore opens <stateDir>/agent.db with SQLite WAL mode and initializes bounded tables.
func OpenStore(stateDir string) (*Store, error) {
	if stateDir == "" {
		stateDir = "."
	}
	if err := os.MkdirAll(stateDir, 0o755); err != nil {
		return nil, fmt.Errorf("mkdir state dir: %w", err)
	}
	dbPath := filepath.Join(stateDir, "agent.db")
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)

	// Enforce WAL mode, incremental auto-vacuum, 64MB WAL cap, & resilient concurrency pragmas.
	pragmas := []string{
		"PRAGMA auto_vacuum=INCREMENTAL;",
		"PRAGMA journal_mode=WAL;",
		"PRAGMA journal_size_limit=67108864;",
		"PRAGMA synchronous=NORMAL;",
		"PRAGMA busy_timeout=5000;",
		"PRAGMA temp_store=MEMORY;",
	}
	for _, p := range pragmas {
		if _, err := db.Exec(p); err != nil {
			db.Close()
			return nil, fmt.Errorf("sqlite pragma %q: %w", p, err)
		}
	}

	schema := `
	CREATE TABLE IF NOT EXISTS events (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		type TEXT NOT NULL,
		payload TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	CREATE TABLE IF NOT EXISTS hard_examples (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		device_id TEXT NOT NULL,
		model_name TEXT NOT NULL,
		model_tag TEXT NOT NULL,
		phash TEXT NOT NULL UNIQUE,
		kl_score REAL DEFAULT 0,
		confidence REAL DEFAULT 0,
		metadata TEXT DEFAULT '{}',
		sample_b64 TEXT DEFAULT '',
		uploaded INTEGER DEFAULT 0,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	CREATE TABLE IF NOT EXISTS incidents (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		device_id TEXT NOT NULL,
		model_name TEXT NOT NULL,
		from_tag TEXT,
		to_tag TEXT,
		trigger_reason TEXT NOT NULL,
		rollback_ms REAL NOT NULL,
		kl_score REAL DEFAULT 0,
		temp_peak_c REAL DEFAULT 0,
		mem_used_pct REAL DEFAULT 0,
		uploaded INTEGER DEFAULT 0,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	CREATE TABLE IF NOT EXISTS kv_state (
		k TEXT PRIMARY KEY,
		v TEXT NOT NULL
	);
	`
	if _, err := db.Exec(schema); err != nil {
		db.Close()
		return nil, err
	}

	maxBytes := defaultMaxHardExampleBytes
	if envMB := strings.TrimSpace(os.Getenv("MLOPS_MAX_BUFFER_MB")); envMB != "" {
		if mb, perr := strconv.ParseInt(envMB, 10, 64); perr == nil && mb > 0 {
			maxBytes = mb * 1024 * 1024
		}
	}
	s := &Store{
		db:                  db,
		maxEvents:           defaultMaxEvents,
		maxHardExamples:     defaultMaxHardExamples,
		maxHardExampleBytes: maxBytes,
		maxIncidents:        defaultMaxIncidents,
	}
	store = s
	return s, nil
}

func (s *Store) Close() error {
	if s != nil && s.db != nil {
		s.ReclaimDiskSpace()
		return s.db.Close()
	}
	return nil
}

// ReclaimDiskSpace incrementally vacuums freed SQLite pages and truncates the WAL journal
// so edge devices under tight flash budgets stay strictly within their disk quota.
func (s *Store) ReclaimDiskSpace() {
	if s == nil || s.db == nil {
		return
	}
	_, _ = s.db.Exec("PRAGMA incremental_vacuum(200);")
	_, _ = s.db.Exec("PRAGMA wal_checkpoint(TRUNCATE);")
}

// AutoVacuumMode returns the configured SQLite auto_vacuum pragma (expects 2 = INCREMENTAL).
func (s *Store) AutoVacuumMode() (int, error) {
	var mode int
	err := s.db.QueryRow("PRAGMA auto_vacuum;").Scan(&mode)
	return mode, err
}

// JournalMode verifies the active SQLite journaling mode (expects "wal").
func (s *Store) JournalMode() (string, error) {
	var mode string
	err := s.db.QueryRow("PRAGMA journal_mode;").Scan(&mode)
	return mode, err
}

// QueueEvent inserts a telemetry payload into the bounded ring buffer, pruning oldest rows
// when MaxEvents is reached so long offline outages never exhaust device storage.
func (s *Store) QueueEvent(eventType string, payload interface{}) error {
	data, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	if _, err := s.db.Exec("INSERT INTO events (type, payload) VALUES (?, ?)", eventType, string(data)); err != nil {
		return err
	}
	if s.maxEvents > 0 {
		_, _ = s.db.Exec(`
			DELETE FROM events WHERE id IN (
				SELECT id FROM events ORDER BY id DESC LIMIT -1 OFFSET ?
			)
		`, s.maxEvents)
	}
	s.enforceGlobalByteCap()
	return nil
}

// PendingEvents returns up to 50 buffered events in FIFO order.
func (s *Store) PendingEvents() ([]StoredEvent, error) {
	rows, err := s.db.Query("SELECT id, type, payload, created_at FROM events ORDER BY id ASC LIMIT 50")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []StoredEvent
	for rows.Next() {
		var e StoredEvent
		if err := rows.Scan(&e.ID, &e.Type, &e.Payload, &e.CreatedAt); err != nil {
			log.Println("scan event err:", err)
			continue
		}
		out = append(out, e)
	}
	return out, nil
}

// CountEvents returns total buffered events currently in the WAL ring buffer.
func (s *Store) CountEvents() (int, error) {
	var n int
	err := s.db.QueryRow("SELECT COUNT(*) FROM events").Scan(&n)
	return n, err
}

// DeleteEvent removes a synced event from the ring buffer.
func (s *Store) DeleteEvent(id int) error {
	_, err := s.db.Exec("DELETE FROM events WHERE id=?", id)
	return err
}

// QueueHardExample records a perceptually deduplicated edge failure sample for unmetered upload.
func (s *Store) QueueHardExample(rec HardExampleRecord) error {
	if rec.PHash == "" {
		rec.PHash = fmt.Sprintf("auto-%d", time.Now().UnixNano())
	}
	if rec.Metadata == "" {
		rec.Metadata = "{}"
	}
	_, err := s.db.Exec(`
		INSERT INTO hard_examples (device_id, model_name, model_tag, phash, kl_score, confidence, metadata, sample_b64)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(phash) DO NOTHING
	`, rec.DeviceID, rec.ModelName, rec.ModelTag, rec.PHash, rec.KLScore, rec.Confidence, rec.Metadata, rec.SampleB64)
	if err != nil {
		return err
	}
	if s.maxHardExamples > 0 {
		_, _ = s.db.Exec(`
			DELETE FROM hard_examples WHERE id IN (
				SELECT id FROM hard_examples ORDER BY id DESC LIMIT -1 OFFSET ?
			)
		`, s.maxHardExamples)
	}
	if s.maxHardExampleBytes > 0 {
		for {
			totalBytes, _ := s.HardExamplesTotalBytes()
			if totalBytes <= s.maxHardExampleBytes {
				break
			}
			res, err := s.db.Exec("DELETE FROM hard_examples WHERE id = (SELECT id FROM hard_examples ORDER BY id ASC LIMIT 1)")
			if err != nil {
				break
			}
			if aff, _ := res.RowsAffected(); aff == 0 {
				break
			}
		}
		s.enforceGlobalByteCap()
	}
	return nil
}

// SetState persists durable scalar daemon state across restarts in SQLite WAL.
func (s *Store) SetState(key, val string) error {
	if s == nil || s.db == nil {
		return nil
	}
	_, err := s.db.Exec("INSERT INTO kv_state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", key, val)
	return err
}

// GetState retrieves durable scalar daemon state persisted across restarts.
func (s *Store) GetState(key string) (string, error) {
	if s == nil || s.db == nil {
		return "", nil
	}
	var v string
	err := s.db.QueryRow("SELECT v FROM kv_state WHERE k = ?", key).Scan(&v)
	return v, err
}

// HardExamplesTotalBytes returns the approximate stored payload size inside the hard-example ring buffer.
func (s *Store) HardExamplesTotalBytes() (int64, error) {
	var total int64
	err := s.db.QueryRow("SELECT COALESCE(SUM(LENGTH(metadata) + LENGTH(sample_b64) + LENGTH(phash)), 0) FROM hard_examples").Scan(&total)
	return total, err
}

// TotalPayloadBytes returns total buffered byte footprint across telemetry events, hard examples, and incidents.
func (s *Store) TotalPayloadBytes() (int64, error) {
	var evBytes, hxBytes, incBytes int64
	_ = s.db.QueryRow("SELECT COALESCE(SUM(LENGTH(payload)), 0) FROM events").Scan(&evBytes)
	hxBytes, err := s.HardExamplesTotalBytes()
	_ = s.db.QueryRow("SELECT COALESCE(SUM(LENGTH(trigger_reason) + LENGTH(model_name)), 0) FROM incidents").Scan(&incBytes)
	return evBytes + hxBytes + incBytes, err
}

// enforceGlobalByteCap preserves critical drift/rollback incidents while evicting lowest-priority
// oldest telemetry events first, then oldest hard examples, when total footprint exceeds maxHardExampleBytes (500MB default).
func (s *Store) enforceGlobalByteCap() {
	if s.maxHardExampleBytes <= 0 {
		return
	}
	evicted := false
	for {
		total, _ := s.TotalPayloadBytes()
		if total <= s.maxHardExampleBytes {
			break
		}
		res, err := s.db.Exec("DELETE FROM events WHERE id = (SELECT id FROM events ORDER BY id ASC LIMIT 1)")
		if err == nil {
			if aff, _ := res.RowsAffected(); aff > 0 {
				evicted = true
				continue
			}
		}
		res2, err2 := s.db.Exec("DELETE FROM hard_examples WHERE id = (SELECT id FROM hard_examples ORDER BY uploaded DESC, id ASC LIMIT 1)")
		if err2 != nil {
			break
		}
		if aff2, _ := res2.RowsAffected(); aff2 == 0 {
			break
		}
		evicted = true
	}
	if evicted {
		s.ReclaimDiskSpace()
	}
}

// PendingHardExamples returns un-uploaded hard examples ready for metered/Wi-Fi trickle upload.
func (s *Store) PendingHardExamples(limit int) ([]HardExampleRecord, error) {
	if limit <= 0 {
		limit = 20
	}
	rows, err := s.db.Query(`
		SELECT id, device_id, model_name, model_tag, phash, kl_score, confidence, metadata, sample_b64, created_at
		FROM hard_examples WHERE uploaded = 0 ORDER BY id ASC LIMIT ?
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []HardExampleRecord
	for rows.Next() {
		var r HardExampleRecord
		if err := rows.Scan(&r.ID, &r.DeviceID, &r.ModelName, &r.ModelTag, &r.PHash, &r.KLScore, &r.Confidence, &r.Metadata, &r.SampleB64, &r.CreatedAt); err == nil {
			out = append(out, r)
		}
	}
	return out, nil
}

func (s *Store) MarkHardExampleUploaded(id int) error {
	_, err := s.db.Exec("UPDATE hard_examples SET uploaded = 1 WHERE id = ?", id)
	return err
}

// RecordIncident logs a local circuit-breaker rollback for future control-plane SLM diagnostics.
func (s *Store) RecordIncident(inc IncidentRecord) error {
	_, err := s.db.Exec(`
		INSERT INTO incidents (device_id, model_name, from_tag, to_tag, trigger_reason, rollback_ms, kl_score, temp_peak_c, mem_used_pct)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, inc.DeviceID, inc.ModelName, inc.FromTag, inc.ToTag, inc.TriggerReason, inc.RollbackMs, inc.KLScore, inc.TempPeakC, inc.MemUsedPct)
	if err != nil {
		return err
	}
	if s.maxIncidents > 0 {
		_, _ = s.db.Exec(`
			DELETE FROM incidents WHERE id IN (
				SELECT id FROM incidents ORDER BY id DESC LIMIT -1 OFFSET ?
			)
		`, s.maxIncidents)
	}
	s.enforceGlobalByteCap()
	return nil
}

// PendingIncidents fetches incidents waiting to be synced to the control plane.
func (s *Store) PendingIncidents() ([]IncidentRecord, error) {
	rows, err := s.db.Query(`
		SELECT id, device_id, model_name, from_tag, to_tag, trigger_reason, rollback_ms, kl_score, temp_peak_c, mem_used_pct, created_at
		FROM incidents WHERE uploaded = 0 ORDER BY id ASC LIMIT 25
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []IncidentRecord
	for rows.Next() {
		var r IncidentRecord
		if err := rows.Scan(&r.ID, &r.DeviceID, &r.ModelName, &r.FromTag, &r.ToTag, &r.TriggerReason, &r.RollbackMs, &r.KLScore, &r.TempPeakC, &r.MemUsedPct, &r.CreatedAt); err == nil {
			out = append(out, r)
		}
	}
	return out, nil
}

func (s *Store) MarkIncidentUploaded(id int) error {
	_, err := s.db.Exec("UPDATE incidents SET uploaded = 1 WHERE id = ?", id)
	return err
}
