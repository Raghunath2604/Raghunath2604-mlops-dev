-- Domain 10: Billing metering, GST/tax invoices, dunning, soft quota grace windows, and notification preferences.

ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS dunning_stage INTEGER DEFAULT 0;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS past_due_since TEXT;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS dunning_grace_until TEXT;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS quota_grace_until TEXT;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS quota_last_warned_pct INTEGER DEFAULT 0;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS billing_legal_name TEXT DEFAULT '';
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS billing_gstin TEXT DEFAULT '';
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS billing_country TEXT DEFAULT 'US';
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS razorpay_subscription_id TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS usage_records (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    usage_date TEXT NOT NULL,
    active_devices INTEGER DEFAULT 0,
    compilation_minutes REAL DEFAULT 0,
    hard_example_bytes BIGINT DEFAULT 0,
    storage_overage_usd REAL DEFAULT 0,
    reconciled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, usage_date)
);

CREATE TABLE IF NOT EXISTS billing_invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT UNIQUE NOT NULL,
    tenant_id TEXT NOT NULL,
    gateway TEXT NOT NULL,
    gateway_ref TEXT,
    plan TEXT NOT NULL,
    currency TEXT NOT NULL,
    subtotal_minor INTEGER NOT NULL,
    tax_minor INTEGER DEFAULT 0,
    total_minor INTEGER NOT NULL,
    gst_rate_pct REAL DEFAULT 0,
    sac_code TEXT DEFAULT '998314',
    customer_legal_name TEXT DEFAULT '',
    customer_gstin TEXT DEFAULT '',
    status TEXT DEFAULT 'paid',
    period_label TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notification_preferences (
    tenant_id TEXT PRIMARY KEY,
    drift_email BOOLEAN DEFAULT TRUE,
    rollback_email BOOLEAN DEFAULT TRUE,
    billing_email BOOLEAN DEFAULT TRUE,
    slack_webhook BOOLEAN DEFAULT TRUE,
    generic_webhook BOOLEAN DEFAULT TRUE,
    marketing_email BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_usage_records_tenant_date ON usage_records (tenant_id, usage_date DESC);
CREATE INDEX IF NOT EXISTS idx_billing_invoices_tenant_created ON billing_invoices (tenant_id, created_at DESC);
