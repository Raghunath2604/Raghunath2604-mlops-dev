-- Migration 001 (UP): Domain 8 — Multi-tenant composite indexes, telemetry range partitioning,
-- append-only audit_log triggers, and read-only SQL Copilot role & tenant-filtered views.

-- 1. Composite indexes on multi-tenant hot paths (PostgreSQL)
CREATE INDEX IF NOT EXISTS idx_devices_owner_status ON devices (owner_id, status);
CREATE INDEX IF NOT EXISTS idx_devices_owner_id ON devices (owner_id, id);
CREATE INDEX IF NOT EXISTS idx_events_owner_device_ts ON events (owner_id, device_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_audit_owner_device_ts ON audit_log (owner_id, device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_owner_ts ON audit_log (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deployments_owner_status_ts ON deployments (owner_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deployments_owner_id ON deployments (owner_id, id);
CREATE INDEX IF NOT EXISTS idx_drift_alerts_owner_dev_res ON drift_alerts (owner_id, device_id, resolved_at);
CREATE INDEX IF NOT EXISTS idx_hard_examples_owner_ts ON hard_examples (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_queue_tenant_status_run ON job_queue (tenant_id, status, next_run_at);

-- 2. Native PostgreSQL time-series range partitioning for high-volume telemetry logs
CREATE TABLE IF NOT EXISTS telemetry_events (
    id TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    payload JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS telemetry_events_default PARTITION OF telemetry_events DEFAULT;
CREATE INDEX IF NOT EXISTS idx_tel_events_owner_dev_ts ON telemetry_events (owner_id, device_id, created_at DESC);

-- 3. Immutable append-only SHA-256 audit chain enforcement triggers
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_log is immutable append-only (% forbidden)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_no_update ON audit_log;
CREATE TRIGGER trg_audit_log_no_update
    BEFORE UPDATE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_audit_log_no_delete ON audit_log;
CREATE TRIGGER trg_audit_log_no_delete
    BEFORE DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- 4. Tenant-filtered read-only views + sandboxed SQL Copilot role (statement_timeout = 2000ms)
CREATE OR REPLACE VIEW v_copilot_devices AS
SELECT id, owner_id, name, hw_class, status, model_name, model_tag, drift_score, latency_ms, last_seen
FROM devices
WHERE current_setting('app.bypass_rls', true) = '1'
   OR owner_id = current_setting('app.current_tenant_id', true);

CREATE OR REPLACE VIEW v_copilot_incidents AS
SELECT id, owner_id, device_id, model_name, from_tag, to_tag, trigger_reason, rollback_ms, kl_score, temp_peak_c, mem_used_pct, created_at
FROM copilot_incidents
WHERE current_setting('app.bypass_rls', true) = '1'
   OR owner_id = current_setting('app.current_tenant_id', true);

CREATE OR REPLACE VIEW v_copilot_hard_examples AS
SELECT id, owner_id, device_id, model_name, model_tag, phash, kl_score, confidence, status, created_at
FROM hard_examples
WHERE current_setting('app.bypass_rls', true) = '1'
   OR owner_id = current_setting('app.current_tenant_id', true);

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'copilot_readonly') THEN
        CREATE ROLE copilot_readonly NOLOGIN;
    END IF;
    ALTER ROLE copilot_readonly SET statement_timeout = '2000ms';
    ALTER ROLE copilot_readonly SET default_transaction_read_only = on;
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM copilot_readonly;
    GRANT SELECT ON v_copilot_devices, v_copilot_incidents, v_copilot_hard_examples TO copilot_readonly;
END
$$;
