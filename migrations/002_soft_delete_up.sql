-- Migration 002 (UP): Soft-delete recovery window columns (7-30 days) on models and devices.
ALTER TABLE models ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;
ALTER TABLE models ADD COLUMN IF NOT EXISTS purge_after TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_models_owner_active ON models (owner_id, deleted_at, name, created_at DESC);

ALTER TABLE devices ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS purge_after TIMESTAMP;
