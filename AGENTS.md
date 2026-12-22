# mlopsde.me — Agent & Skill Project Guidelines

This file aligns Antigravity, Claude Code, `gstack`, and `founder-*` skills with the live production architecture of `mlops-dev`.

## Canonical Identity & Live Stack
- **Domain:** `https://mlopsde.me` (do **not** use legacy `mlops.dev` or `get.mlops.dev`).
- **Release:** `v0.8.0` (GitHub Releases: static CGO-free Go binaries `<8 MB` on Linux, CycloneDX 1.5 `sbom.cdx.json`, `SHA256SUMS.txt`).
- **Hosting:** Vercel project `mlops-dev` (`--scope raghunathareddygr94-9147s-projects`, Python `3.12` pinned in `frontend/.python-version`, `psycopg2-binary==2.9.13`).
- **Database:** Pooled Neon PostgreSQL (never pass startup `options="-c statement_timeout=..."` to pooler URLs).
- **Edge / Security:** Cloudflare Free (`_dmarc`, SPF, DKIM, `Full (strict)`, Always Use HTTPS, TLS 1.2 min, TLS 1.3 On, Email 2FA Active, CT alerts → `r25604423@gmail.com`, Brotli, HTTP/3, Turnstile Managed widget on `/login`).
- **Observability:** Sentry (`building-mlopsdeme`, EU `de.sentry.io`, `mlops-backend` + `mlops-frontend`, 60s external uptime monitor `2933956` on `/readyz`).
- **Email:** Live SMTP (`email_provider: "smtp"`), `UNSUBSCRIBE_SECRET` configured in Vercel Production.
- **Billing (`sdk/server/billing.py` — `PLAN_CATALOG` single source of truth):**
  - Free: `$0` / `₹0` (`10` devices, `2 GB`, `30` compile mins)
  - Starter Pro: `$49` / `₹3,999` (`25` devices, `25 GB`, `200` compile mins)
  - Growth: `$99` / `₹7,999` (`50` devices, `100 GB`, `600` compile mins)
  - Fleet / Team: `$499` / `₹41,999` (`500` devices, `500 GB`, `3,000` compile mins)
  - Storage overage: `$0.08/GB`
  - Tiers unlock strictly via verified backend Stripe/Razorpay webhooks — never frontend redirects.

## Non-Negotiable Repo Invariants
1. **8/8 Byte-Identical Parity:** Every edit to any of these `sdk/server/` files MUST be mirrored identically to `frontend/api/`:
   - `api.py` ↔ `index.py`
   - `billing.py`, `ota_crypto.py`, `copilot.py`, `email_service.py`, `resilience.py`, `model_safety.py`, `validators.py`
2. **Frontend Build & Sitemap:** After editing `frontend/web/**` or `frontend/fonts/fonts.css`, run `npm run build` in `frontend/` (rebuilds hashed assets + `frontend/sitemap.xml`, excluding `*-redirect.html`).
3. **Accessibility & CWV Budgets:** Lighthouse CI (`cwv-audit.yml`) enforces `LCP <= 2500ms`, `CLS <= 0.1`, `TBT <= 200ms` (desktop), and `a11y >= 95` (WCAG AA `#C2410C` / `#B9380D` for orange buttons/text).
4. **Windows PowerShell Rules:** Run commands from `mlops-dev/` (parent dir sits inside a home-dir git repo). Use `;` and `$LASTEXITCODE`, never `&&`/`||`. Use `python -m pytest sdk/tests/` (not bare `pytest`).
5. **Security & Privacy:** Never commit, print, or ask users to paste secret keys (`sk_*`, `whsec_*`, `RAZORPAY_KEY_SECRET`, SMTP passwords, TOTP secrets). Always keep `master` and `main` fast-forwarded and identical.
