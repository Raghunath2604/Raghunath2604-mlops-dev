-- Migration 001 (DOWN): Revert Domain 8 indexes, telemetry partition table, audit triggers, and copilot views.
DROP VIEW IF EXISTS v_copilot_hard_examples;
DROP VIEW IF EXISTS v_copilot_incidents;
DROP VIEW IF EXISTS v_copilot_devices;

DROP TRIGGER IF EXISTS trg_audit_log_no_update ON audit_log;
DROP TRIGGER IF EXISTS trg_audit_log_no_delete ON audit_log;
DROP FUNCTION IF EXISTS prevent_audit_log_mutation();

DROP TABLE IF EXISTS telemetry_events_default;
DROP TABLE IF EXISTS telemetry_events;

DROP INDEX IF EXISTS idx_job_queue_tenant_status_run;
DROP INDEX IF EXISTS idx_hard_examples_owner_ts;
DROP INDEX IF EXISTS idx_drift_alerts_owner_dev_res;
DROP INDEX IF EXISTS idx_deployments_owner_id;
DROP INDEX IF EXISTS idx_deployments_owner_status_ts;
DROP INDEX IF EXISTS idx_audit_owner_ts;
DROP INDEX IF EXISTS idx_audit_owner_device_ts;
DROP INDEX IF EXISTS idx_events_owner_device_ts;
DROP INDEX IF EXISTS idx_devices_owner_id;
DROP INDEX IF EXISTS idx_devices_owner_status;
