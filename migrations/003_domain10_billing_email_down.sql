-- Down migration for Domain 10 billing, metering, and notification preferences.

DROP INDEX IF EXISTS idx_billing_invoices_tenant_created;
DROP INDEX IF EXISTS idx_usage_records_tenant_date;
DROP TABLE IF EXISTS notification_preferences;
DROP TABLE IF EXISTS billing_invoices;
DROP TABLE IF EXISTS usage_records;

ALTER TABLE api_keys DROP COLUMN IF EXISTS razorpay_subscription_id;
ALTER TABLE api_keys DROP COLUMN IF EXISTS billing_country;
ALTER TABLE api_keys DROP COLUMN IF EXISTS billing_gstin;
ALTER TABLE api_keys DROP COLUMN IF EXISTS billing_legal_name;
ALTER TABLE api_keys DROP COLUMN IF EXISTS quota_last_warned_pct;
ALTER TABLE api_keys DROP COLUMN IF EXISTS quota_grace_until;
ALTER TABLE api_keys DROP COLUMN IF EXISTS dunning_grace_until;
ALTER TABLE api_keys DROP COLUMN IF EXISTS past_due_since;
ALTER TABLE api_keys DROP COLUMN IF EXISTS dunning_stage;
