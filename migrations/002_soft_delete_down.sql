-- Migration 002 (DOWN): Remove soft-delete columns and index.
DROP INDEX IF EXISTS idx_models_owner_active;
ALTER TABLE models DROP COLUMN IF EXISTS purge_after;
ALTER TABLE models DROP COLUMN IF EXISTS deleted_at;
ALTER TABLE devices DROP COLUMN IF EXISTS purge_after;
ALTER TABLE devices DROP COLUMN IF EXISTS deleted_at;
