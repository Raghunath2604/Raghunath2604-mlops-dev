# mlopsde.me — Launch Plan & Current Status

## 1. Cheap Real-World Test First (5-Device Pilot)
Before spending on paid acquisition, run a 5-node pilot on physical hardware (e.g., Jetson Orin Nano / RPi5 + Hailo-8):
- **Pass criteria:**
  1. `curl -fsSL https://mlopsde.me/install.sh | sh` installs the signed `v0.8.0` static Go agent cleanly.
  2. `bsdiff4` delta OTA update verifies Ed25519 + SHA-256 and swaps atomically.
  3. Simulated fault triggers local rollback in `<300ms` without manual intervention.

---

## 2. Launch Readiness Checklist (Updated 2026-12-22)
- [x] Production site & control plane live at `https://mlopsde.me` (28 clean sitemap URLs, `a11y=100`, `seo=100`, `perf=98–100`).
- [x] Reproducible `v0.8.0` Go edge-agent GitHub Release published (3 binaries, CycloneDX 1.5 SBOM, SHA-256 digests).
- [x] All `67/67` SDK tests, `9/9` Playwright E2E tests, `8/8` parity checks, and Node 24 CI workflows verified.
- [x] Cloudflare `_dmarc`, `Full (strict)`, Always Use HTTPS, TLS 1.2 min, CT alerts, Email 2FA, Brotli, HTTP/3, and Turnstile widget live.
- [x] Sentry error tracking (`mlops-backend` + `mlops-frontend`) and 60s external uptime monitor (`2933956`) live.
- [x] Live SMTP transactional email active (`UNSUBSCRIBE_SECRET` configured).
- [x] Stripe Sandbox (`STRIPE_PRICE_*`) and Razorpay Test Mode (`RAZORPAY_PLAN_*`) recurring plans created and saved in Vercel.
- [ ] Paste `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` directly into Vercel (`Production`, Sensitive) and redeploy.
- [ ] Complete Razorpay Live Mode Individual KYC (resolve bank-account name mismatch vs personal PAN).
- [ ] Verify Cloudflare Email Routing forwards `security@`, `dmarc@`, and `hello@mlopsde.me`.
- [ ] Redeploy `mlops-dev-server` on the correct Render account (`RENDER_DEPLOY_HOOK`) or repoint/remove the stale `api.mlopsde.me` CNAME.
- [ ] Optional: add Better Stack secondary monitor across `/`, `/status`, `/api/healthz`, `/readyz`, and flip `TURNSTILE_ENFORCE=true` after verifying interactive login.

---

## 3. Public Launch Day & First 30 Days
- **T-0:** Publish Show HN, Product Hunt, and technical write-up linking `https://mlopsde.me`, `/benchmarks`, and `v0.8.0` GitHub Release.
- **Days 7 / 14 / 30 review targets (estimates to calibrate against real traffic):**
  - Funnel: `landing_view → install_copied → signup → first_node_connected → first_deploy` (tracked in `analytics.js`).
  - Watch: 0 bricked devices, `<300ms` rollback median, `/readyz` uptime `>= 99.9%`, first paying teams on Starter Pro (`$49`/`₹3,999`) and Growth (`$99`/`₹7,999`).
