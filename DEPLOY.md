# mlopsde.me — Production Deploy Guide

Canonical domain: **`https://mlopsde.me`** · Release: **`v0.8.0`** · Contact: `hello@mlopsde.me` / `security@mlopsde.me`

---

## 1. Vercel Frontend + Serverless API (`mlopsde.me`)
Project: `mlops-dev` · Scope: `raghunathareddygr94-9147s-projects` · Python `3.12` pinned via `frontend/.python-version`.

```powershell
Set-Location mlops-dev\frontend
npm run build
vercel --prod --yes --scope raghunathareddygr94-9147s-projects
```

Verify live readiness:
- `https://mlopsde.me/readyz` → `200 OK` (`database: "postgres"`, `ed25519_signing: true`, `sentry_enabled: true`)
- `https://mlopsde.me/api/healthz` → `200 OK`
- `https://mlopsde.me/sitemap.xml` → 28 clean public URLs
- `https://mlopsde.me/.well-known/security.txt` → RFC 9116 policy (`Expires: 2027-12-31`)

---

## 2. Backend Parity Rule (Required Before Every Deploy)
All 8 pairs between `sdk/server/` and `frontend/api/` MUST stay byte-identical (SHA-256 enforced in CI):
- `api.py` ↔ `index.py`
- `billing.py`, `ota_crypto.py`, `copilot.py`, `email_service.py`, `resilience.py`, `model_safety.py`, `validators.py`

---

## 3. Render Secondary Control Plane (Optional)
- Blueprints: `render.yaml` and `sdk/server/render.yaml` (`healthCheckPath: /readyz`).
- Set GitHub Actions secret `RENDER_DEPLOY_HOOK` so `.github/workflows/deploy.yml` triggers automatic redeploys on push.
- Required environment vars (configured in Vercel/Render dashboard, never committed):
  - Database & security: `DATABASE_URL` (pooled Neon URL), `SESSION_SECRET`, `UNSUBSCRIBE_SECRET`, `TURNSTILE_SECRET`, `TURNSTILE_HOSTNAMES=mlopsde.me`
  - Email: `SMTP_SERVER`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` (or `RESEND_API_KEY`)
  - Observability: `SENTRY_DSN`
  - Billing: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_{STARTER_PRO,GROWTH,TEAM}`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_{STARTER_PRO,GROWTH,TEAM}`

---

## 4. Cloudflare Edge & DNS (`mlopsde.me`)
- SSL/TLS: **`Full (strict)`**, **Always Use HTTPS: On**, **Minimum TLS: 1.2**, **TLS 1.3: On**, **CT Monitoring: On**.
- Email DNS: SPF, DKIM, and `_dmarc.mlopsde.me` (`p=none; rua=mailto:dmarc@mlopsde.me`).
- Performance: Brotli compression, HTTP/3 (QUIC), immutable caching on hashed assets and `?v=2` WOFF2 fonts.
- Bot protection: Turnstile Managed widget on `/login` (`Bot Fight Mode` kept **Off** so Go agents/webhooks are never blocked).

---

## 5. Edge Agent Release (`v0.8.0`) & Verification
Push an annotated tag to trigger `.github/workflows/release-agent.yml` (publishes static CGO-free `linux/amd64`, `linux/arm64`, `darwin/arm64` binaries, CycloneDX 1.5 `sbom.cdx.json`, and `SHA256SUMS.txt`):

```powershell
git tag -a v0.8.0 -m "Release v0.8.0"
git push origin v0.8.0
```

Run local verification before pushing:

```powershell
python -m pytest sdk/tests/
Set-Location edge-agent; go vet ./...; Set-Location ..
```

## 6. Production readiness upgrade review

See [the 32-item audit, verification results and owner-side rollout checklist](docs/PRODUCTION_READINESS.md). Review the database fail-closed behavior, production bootstrap credentials, pagination compatibility, opt-in tracing, backup configuration, and guarded rollback workflow before promoting a release.
