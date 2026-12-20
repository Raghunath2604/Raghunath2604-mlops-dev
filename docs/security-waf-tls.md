# Domain 9 Security Posture: WAF, Turnstile, KMS Signing, TLS 1.3 & AES-256

This runbook documents the external cloud controls paired with the code-level hardening in `mlops-dev`.

## 1. KMS / HSM Protection for OTA Signing Keys (`mlops-ctrl-v1`)
Set `MLOPS_REQUIRE_KMS=true` in production so `ota_crypto.py` refuses raw `.env`/DB Ed25519 keys.

Supported `MLOPS_SIGNING_PROVIDER` modes:
- **`vault` (Recommended for native Ed25519):**
  - `VAULT_ADDR`, `VAULT_TOKEN`, `VAULT_TRANSIT_MOUNT` (default `transit`), `VAULT_TRANSIT_KEY` (default `mlops-ctrl-v1`), optional `VAULT_NAMESPACE`.
  - Create key: `vault write -f transit/keys/mlops-ctrl-v1 type=ed25519 exportable=false`.
- **`gcp_kms` (Native Ed25519 Cloud HSM/KMS):**
  - `GCP_KMS_KEY_VERSION` (`projects/.../locations/.../keyRings/.../cryptoKeys/.../cryptoKeyVersions/1`), plus Workload Identity (`google-auth`) or short-lived `GCP_KMS_ACCESS_TOKEN`.
- **`aws_kms` (Envelope-encrypted Ed25519 seed):**
  - `AWS_KMS_KEY_ID`, `AWS_REGION`, `MLOPS_ED25519_PRIVATE_KEY_ENCRYPTED_B64` (requires `boto3`).

## 2. Cloudflare OWASP WAF & Turnstile Bot Defense
1. Proxy `mlopsde.me` through Cloudflare (orange cloud) with **SSL/TLS mode: Full (Strict)** and **Minimum TLS Version: TLS 1.3**.
2. Enable **Cloudflare Managed Ruleset** and **OWASP Core Ruleset** (Anomaly Threshold: Medium; Action: Managed Challenge).
3. Add Rate-Limiting rules on:
   - `POST /v1/auth/login`, `POST /v1/auth/register` (20 req/min/IP)
   - `POST /api/waitlist`, `POST /v1/public/copilot` (10 req/min/IP)
4. Create a Turnstile widget for `mlopsde.me` (do **not** add `localhost`/`127.0.0.1`), mount the `cf-turnstile` widget with your site key on `login.html` / `index.html`, then set:
   - `TURNSTILE_SECRET` (secret env var on Vercel / Render)
   - `TURNSTILE_HOSTNAMES=mlopsde.me`
   - `TURNSTILE_ENFORCE=true` (switches missing-token handling to strict fail-closed HTTP `400 TURNSTILE_REQUIRED`; any supplied token is always verified against Cloudflare `siteverify` even before `TURNSTILE_ENFORCE=true` is enabled).

## 3. Webhook Signing Secrets
Configure these secrets to enforce constant-time HMAC verification (`401` on invalid/missing signatures):
- `STRIPE_WEBHOOK_SECRET` -> `POST /v1/billing/webhook` (`Stripe-Signature`)
- `RAZORPAY_WEBHOOK_SECRET` -> `POST /v1/billing/razorpay/webhook` (`X-Razorpay-Signature`, HMAC-SHA256)
- `GITHUB_WEBHOOK_SECRET` -> `POST /v1/webhooks/github` (`X-Hub-Signature-256`, HMAC-SHA256)

## 4. Encryption in Transit & at Rest
- **In transit:**
  - Browser -> Vercel / Cloudflare Edge: HTTPS + HSTS (`max-age=63072000; includeSubDomains; preload`).
  - Go Edge Agent -> Control Plane: `tls.VersionTLS13` enforced by default (`edge-agent/main.go`); set `MLOPS_TLS_MIN_VERSION=1.2` only for legacy corporate TLS proxies.
- **At rest (AES-256):**
  - PostgreSQL (Neon / RDS): provider-managed AES-256 storage & WAL backups.
  - Redis: enable provider TLS (`rediss://`) and AES-256 encrypted persistence/snapshots.
  - Cloudflare R2 / AWS S3: R2 encrypts all objects at rest automatically with AES-256; for AWS S3, set `S3_SERVER_SIDE_ENCRYPTION=AES256` so presigned `PUT` URLs sign and enforce `x-amz-server-side-encryption: AES256`.

## 5. Least-Privilege IAM Policies (R2 / S3)
Apply the prefix-scoped policy templates under `docs/iam-policies/`:
- `worker-artifact-policy.json` — worker read/write scoped strictly to `models/${TENANT_ID}/*` and `deltas/${TENANT_ID}/*`.
- `tenant-ring-buffer-policy.json` — `PutObject`-only scoped to `ring-buffers/${TENANT_ID}/*`.
- `backup-bucket-policy.json` — append-only WAL/PITR backups with explicit `DeleteObject` Deny and SSE requirement.

## 6. Vulnerability Disclosure (`security.txt`)
- Published at `https://mlopsde.me/.well-known/security.txt` (`Contact: mailto:security@mlopsde.me`).
- Action required: generate a real PGP keypair, publish the ASCII-armored public key at `https://mlopsde.me/.well-known/pgp-key.asc`, and add `Encryption: https://mlopsde.me/.well-known/pgp-key.asc` to `frontend/.well-known/security.txt`.
