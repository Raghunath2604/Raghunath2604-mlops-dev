# mlopsde.me — Operations, Systems & Risk Register

## 1. Automated Monitoring & Operating Routines
1. **Every 60 seconds — External Uptime Probe:** Sentry Uptime Monitor (`2933956`, `mlops-backend`) probes `GET https://mlopsde.me/readyz` (`15s` timeout, `100%` uptime across `584` recorded checks, avg `296ms`).
2. **Every 6 hours — Synthetic CI Probe:** GitHub Actions `health-probe.yml` verifies `/`, `/status`, `/api/healthz`, `/readyz`, 6 Pillars, and SDK tests.
3. **Daily 04:00 UTC — Live E2E Smoke:** GitHub Actions `playwright-smoke.yml` verifies signup/login, pricing, `/status`, `/v1/public/copilot`, and `/v1/compiler/compile`.
4. **Incident Response:** 5-minute runbooks live at `docs/runbooks/README.md` (DB Pool Exhaustion, Compiler Queue Backlog, Bad OTA Rollout, Signing Key Rotation) + `docs/runbooks/postmortem-template.md`.

---

## 2. Live Infrastructure Stack
- **Edge CDN, DNS & Security:** Cloudflare Free plan (`_dmarc`, SPF, DKIM, `Full (strict)` SSL/TLS, Always Use HTTPS, TLS 1.2 min / TLS 1.3 On, CT Monitoring alerts → `r25604423@gmail.com`, Email 2FA Active, Brotli, HTTP/3, Turnstile Managed widget).
- **Control Plane & Frontend Hosting:** Vercel (`mlops-dev`, Python `3.12` pinned, `psycopg2-binary==2.9.13`, `sentry-sdk==3.1.0`) + Render Blueprint (`render.yaml` / `sdk/server/render.yaml` aligned to `/readyz`; note `api.mlopsde.me` CNAME still points to a stale Render host).
- **Database:** Pooled Neon PostgreSQL (`~1.14–3.27ms` warm latency on `/readyz`, RLS policies enabled, append-only SHA-256 audit chain) + SQLite WAL ring-buffer on edge devices.
- **Error Tracking:** Sentry (`building-mlopsdeme`, EU `de.sentry.io`, `mlops-backend` + `mlops-frontend`, high-priority email alerts).
- **Transactional Email:** Live SMTP configured in Vercel Production (`email_provider: "smtp"`, `UNSUBSCRIBE_SECRET` active, RFC 8058 unsubscribe headers).
- **Billing Gateways (Test Mode prepared):** Stripe Sandbox webhook (`we_1UopWxCwhseAOU5tfeLXCskg`) + 3 USD monthly `STRIPE_PRICE_*` IDs and Razorpay Test Mode (`acc_UEQUpL0AfWfM2o`) + 3 INR monthly `RAZORPAY_PLAN_*` IDs saved in Vercel Production; secret keys & Razorpay Live Mode bank-name/PAN KYC still pending.

---

## 3. Operational Risk Register

| Risk | Severity | Probability | Mitigation |
|---|:---:|:---:|---|
| **Intermittent Edge Disconnects** | High | High | Local SQLite WAL ring-buffer with hard disk quota and offline-first sync. |
| **Cellular OTA Download Failure** | High | Medium | Ed25519 signature + SHA-256 checksum verification prior to atomic A/B symlink swap. |
| **Silent Model Drift** | High | High | Baseline sample-size validation + KL-divergence monitoring + `<300ms` local rollback. |
| **Cross-Tenant Data Leak** | Critical | Low | Server-side auth enforcement, PostgreSQL RLS, `org_id` scoping, read-only SQL Copilot role (`LIMIT 100`, `2000ms` timeout). |
| **Payment Gateway Activation Delay** | Medium | High | Dual-gateway architecture (Stripe USD + Razorpay INR/UPI Individual) prepared so either gateway can go live independently. |
| **Unrouted DMARC / Security Mail** | Medium | Medium | Verify Cloudflare Email Routing forwards `security@`, `dmarc@`, and `hello@mlopsde.me` to a monitored inbox. |
