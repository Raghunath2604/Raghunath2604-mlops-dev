# Changelog

All notable releases and engineering milestones for `mlopsde.me` are documented here.

## Unreleased

### Changed
- Upgraded frontend build stack to `vite@8.4.5`, `@vitejs/plugin-react@6.4.0`, `@tailwindcss/vite@4.3.5`, `tailwindcss@4.3.5`, `lucide-react@1.95.0`, and explicitly declared `esbuild@0.28.2` while keeping `react@18.3.1` to preserve mobile LCP/TBT budgets (`app-*.js` `-39 B` brotli smaller).
- Removed unused `framer-motion` and `three` dependencies from `frontend/package.json`.
- Switched `frontend/vite.config.js` from `__dirname` to `import.meta.dirname`.
- Upgraded `@playwright/test` to `1.66.1`.
- Added missing `RAZORPAY_PLAN_*`, `RESEND_API_KEY`, and `SMTP_*` env placeholders to `render.yaml` and `sdk/server/render.yaml`.
- Added `AGENTS.md`, `CLAUDE.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, PR/issue templates, and `founder/pilot-playbook.md`.
- Rewrote `DEPLOY.md` and `INVESTOR_PITCH_AND_ARCHITECTURE.md` and synced live `founder/` strategy docs to `mlopsde.me` `v0.8.0`.

### Fixed
- Updated remaining `v0.7.0` labels in `frontend/dashboard.html` to `v0.8.0`.

## v0.8.0

### Added
- Static CGO-free Go edge agent binaries (`linux/arm64`, `linux/amd64`, `darwin/arm64`) with CycloneDX 1.5 SBOM (`sbom.cdx.json`) and SHA-256 digests (`SHA256SUMS.txt`).
- Upgraded `edge-agent` to `go 1.26.0` and `modernc.org/sqlite v1.64.0`.
- Sentry backend & frontend error tracking plus 60s external uptime monitor on `/readyz`.
- Cloudflare Turnstile Managed widget on `/login`, `_dmarc` DNS, `Full (strict)` TLS 1.2/1.3, Email 2FA, Brotli, and HTTP/3.
- WCAG AA contrast fixes and form `aria-label` attributes achieving Lighthouse `a11y=100` (CI enforced `>= 95`).
- Node 24 GitHub Actions majors and pinned `frontend/requirements.lock` (`psycopg2-binary==2.9.13`, `sentry-sdk==3.1.0`, `cryptography==51.0.1`).
