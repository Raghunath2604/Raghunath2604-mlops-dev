# Production readiness upgrade — 32-item engineering handoff

**Project:** mlopsde.me edge MLOps control plane
**Source:** User-supplied GitHub main-branch archive, commit `baf7a511c2ace8edfde1efd01417e8cc40bcd5db`
**Delivery:** Reviewable source changes; no deployment, external account changes, or production write operations performed.

## Executive summary

The repository already contained many components in the requested checklist. This upgrade preserves those implementations and focuses on concrete gaps. The source audit found 18 items with code or configuration improvements, 10 items already represented in the repository, and four items that need owner-side infrastructure validation or activation. An existing implementation is not a certification of its production behavior.

Important changes:

- Fixed bounded device pagination (including status filters beyond the original scan cap), exact matching totals, model-version pagination, and operator search/pagination.
- Removed repeated OAuth queries per operator, repeated peer convergence queries on heartbeats, and repeated simulator device lookups.
- Improved dashboard page navigation, loading/error states, stale-response protection, and optimistic preference rollback.
- Made Argon2id explicit; successful legacy password login upgrades the hash without rehashing every current login. Production no longer uses a known default bootstrap credential. Revoked operators are refused on administrator routes.
- Production database failures fail closed rather than silently using per-instance SQLite.
- Added opt-in OTLP HTTP span export correlated to existing W3C tracing and a cumulative request-duration histogram.
- Improved backup success criteria and snapshot verification, including WAL-aware SQLite restoration checks.
- Prepared optional staging replica/load-balancer configuration and an owner-approved Vercel production rollback gate.
- Preserved all eight byte-identical backend mirror pairs.

## 32-item audit

| # | Requirement | Source status | Evidence / verification boundary |
|---:|---|---|---|
| 1 | Redis caching | Present | `_get_redis_client`, `_cache_get_json`, tenant-scoped manifest/model caches and invalidation already exist in `sdk/server/api.py`. Real Redis hit-rate and failure behavior need staging validation. |
| 2 | Debounce search | Improved | Existing dashboard/FAQ/docs debounce retained. Admin search now debounces server requests by 250 ms, resets pagination, and rejects stale responses. Node test covers response ordering. |
| 3 | Lazy-load images | Present | Below-fold hardware images in `frontend/web/src/components/RealHardwareFleet.jsx` and docs use lazy loading and async decoding. Above-fold images intentionally remain eager. |
| 4 | Convert photos to WebP | Present | Existing photo assets and current page references use WebP; no active JPG/JPEG references found in checked HTML/JSX/CSS. Retained original image assets rather than deleting source/fallback data. |
| 5 | Paginate API results | Improved | `/v1/devices`, `/v1/models`, `/v1/admin/users`; updated OpenAPI and corresponding UI pagination. Deployments/audit already cursor-paginated. Tests exercise filtering, tenant scope, multi-page results and limits. |
| 6 | Fix N+1 queries | Improved | Batches OAuth accounts for each page, aggregates heartbeat peer convergence once, batches simulator lookups. Tests verify the operator and heartbeat query shape. No claim that every query in the codebase is optimized. |
| 7 | Brotli compression | Owner validation | Existing Cloudflare Brotli setup documented in `DEPLOY.md`. Confirm actual `Content-Encoding: br` on compressible live assets; no edge settings changed. |
| 8 | Skeleton loaders | Improved | Existing skeleton styles retained; added admin operator skeleton, retry feedback for empty dashboard loads. Node checks exercise operator loading flow; visual browser check pending. |
| 9 | Optimistic UI | Improved | Notification preference PUTs are serialized; failed writes restore last confirmed display, ambiguous timeout is reported honestly. Existing optimistic device deletion retained. |
| 10 | Prevent layout shifts | Improved | Existing image dimensions and hero reserve space retained; supplied explicit dimensions on dashboard auth logo and stable loader/controls. Actual CLS still requires Lighthouse/browser measurement. |
| 11 | Responsive layouts | Improved | Existing responsive dashboard CSS preserved; search and paging controls wrap on small widths. Mobile visual/interaction validation pending. |
| 12 | Proper empty states | Improved | Empty operators vs request error are distinct; explicit retries for unavailable device, model and rollout data. Clear Filters also clears device search. |
| 13 | Smooth page transitions | Present | Existing `@view-transition` and `prefers-reduced-motion` handling in both theme styles. No new animation dependencies. |
| 14 | Argon2id passwords | Improved | Explicit Argon2id, legacy bcrypt/PBKDF2 migration on successful login, compare-and-swap updates, no unnecessary rehash; production requires Argon2 for new hashes. Weak default admin bootstrap blocked. Regression tests passed. |
| 15 | Keep API keys server-side | Present | Existing server environment usage and secret-scan workflow. Repository's frontend secret-pattern scan checked 67 files with zero matches; not an exhaustive secret audit. |
| 16 | RBAC | Improved | Existing role/tenant/scoped-key checks retained; administrator endpoint now requires approved account status. Existing auth and tenant-isolation test suites pass. |
| 17 | Prevent SQL injection | Improved | New filtering uses parameterized SQL, literal LIKE escaping and fixed query structure, plus existing Copilot read-only SQL protections. Regression tests cover malicious/special-character search. |
| 18 | Rate limiting | Present | Flask-Limiter, Redis token bucket and database fallback; existing rate limit tests. Shared-store behavior needs staging load test. |
| 19 | Secure cookies | Improved | Production cookies explicitly secure even behind an HTTP proxy, preserving HttpOnly, SameSite and CSRF behavior. Existing auth regression tests pass. |
| 20 | Horizontal scaling | Configuration ready | Optional `docker-compose.scaled.yml` lets API replicas share PostgreSQL/Redis and avoids fixed host-port collisions. Actual Docker/hosting and load tests pending; Vercel scaling is provider-managed. |
| 21 | Job queue | Present | Durable `job_queue`, worker, retries and DLQ already exist; existing scale tests exercise asynchronous compile/webhook cases. Confirm separate worker scheduling in chosen live host. |
| 22 | Stateless servers | Improved | Production now fails closed on missing/unavailable shared DB instead of local fallback. Scaling overlay requires shared session secret. Confirm shared signing secrets, storage, distributed rate limiting and replica behavior; simulation/metrics retain bounded process-local state. |
| 23 | Load balancing | Configuration ready | Staging Nginx config uses Docker DNS for replica routing, bounded timeouts and no retry of sent non-idempotent mutations. Not executed against Docker or production. |
| 24 | Circuit breakers | Present | Existing `resilience.py` and Redis/external-service breakers, existing tests. Per-process breaker behavior is not a cluster-wide guarantee. |
| 25 | Idempotency keys | Present | Heartbeat and deployment replay logic with durable keys, existing sequential replay tests. Concurrent same-key execution and crash recovery still need dedicated integration validation. |
| 26 | Automated backups | Improved | Existing scheduled snapshot/upload; remote mode now refuses missing storage configuration, missing AWS CLI or failed archive inspection/upload. SQLite drill uses online backup to include WAL and verifies hashed audit rows rather than claiming validity blindly. Real PostgreSQL restore, remote retention/encryption and PITR require owner configuration/testing. |
| 27 | Structured logging | Present | Existing structured request JSON logs with request/trace IDs and latency, covered by SRE tests. Avoid logging secrets. |
| 28 | OpenTelemetry tracing | Implemented | Opt-in SDK + OTLP HTTP exporter emits server spans with matched route/method/status, existing W3C trace correlation. In-memory exporter integration test passes; remote collector not configured/tested. |
| 29 | API timeouts | Improved | Existing upstream timeouts retained; dashboard timeout covers response body, stale GET cache entries can't repopulate after mutation. DB startup connection timeout and staged Nginx timeouts. |
| 30 | Integration tests | Improved | Added 14 Python regression tests plus four Node UI logic tests; Node tests integrated in frontend CI. Existing test suite still passes. |
| 31 | Automated rollbacks | Configuration ready | New protected manual-dispatch release gate automatically requests rollback after three failed checks only for the supplied current production deployment, then verifies recovery. Mocked tests pass; workflow disabled by default, requires owner secrets, known-good compatible target and protected environment. Not unattended continuous deployment or DB rollback. |
| 32 | Monitor p95 API latency | Improved | Existing rolling p95/p99 metrics retained; new cumulative histogram and fleet p95 alert need stable, separate process scrape targets or collector integration. Histogram test passes; no real production latency measurements claimed. |

## Validation summary

- Original baseline: **114 passed** Python tests.
- Updated: **128 passed** Python tests (14 new regression tests). Test harness emitted one pre-existing plugin deprecation warning.
- Four Node UI logic tests passed, including stale-response prevention and pagination.
- All eight backend mirror pairs byte-identical.
- Frontend `npm ci` and `npm run build` passed. Static inline script syntax checks and OpenAPI JSON parse passed.
- Client secret-pattern scan: 67 source/build files, zero matches.
- Browser Playwright tests were **not run**: preinstalled Chromium lacked its executable and the browser CDN download was blocked. The UI tests use actual inline script functions with DOM/network doubles; they do not certify visual layout.
- No Docker replica execution, live PostgreSQL/Redis service, OTLP collector, Vercel rollback, real backup upload, Go-agent race suite, or production Lighthouse measurement was performed in this workspace. The Go agent source was unchanged.

## Owner-side rollout checklist (do not deploy directly to main)

1. Review patch in a new branch. Confirm the archive commit is the same base, or rebase and resolve differences first.
2. Review existing production `DATABASE_URL` and shared `SESSION_SECRET` configuration. Production now requires a shared database rather than using SQLite during outages. Check readiness and all authorization paths against a separate PostgreSQL staging database.
3. If creating a fresh DB, configure a strong, owner-managed `ADMIN_BOOTSTRAP_PASSWORD` (at least 16 characters; never share in chat). Without one a random inaccessible bootstrap password is generated. Confirm existing administrators are not using the old local-default credential; rotate via an approved recovery process if needed.
4. For staging replica test with a new isolated DB and TLS gateway, use Docker Compose v2 supporting `!reset`. Supply `POSTGRES_PASSWORD` (URL-safe for its DSN), `MLOPS_SESSION_SECRET`, `ADMIN_BOOTSTRAP_PASSWORD`, common signing configuration and external storage when needed. Do not use live database credentials.
   ```powershell
   docker compose -f docker-compose.yml -f docker-compose.scaled.yml config --quiet
   docker compose -f docker-compose.yml -f docker-compose.scaled.yml up -d --build --scale api=3
   ```
   Inspect `/readyz`, replica traffic and DB pool, test logout/session refresh across replicas, queues, Redis failure and retry safety. The compose overlay is optional, not a replacement for Vercel production hosting.
5. Configure OTLP HTTP exporter only after approving a trusted collector endpoint. Set `OTEL_EXPORTER_OTLP_ENDPOINT` (collector base URL) or `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (full trace URL), optional `OTEL_SERVICE_NAME`, headers through secret settings, and sampling via standard OTEL variables. Never log exporter headers. Verify span delivery in staging (serverless runtimes may freeze background exporters).
6. For Prometheus, scrape stable individual API process targets and authenticate to `/v1/metrics`. The cumulative histogram is aggregatable across distinct processes; a randomly load-balanced Gunicorn metrics endpoint is not a valid per-worker scrape. Verify alerts and use synthetic external uptime checks for provider/serverless deployment.
7. Configure private remote backup bucket, S3/R2 secrets, encryption, retention and restore policy. The scheduled production backup now fails loudly rather than falsely claiming success when required secrets are missing. Run a restore against a separate non-production database and verify RPO/RTO; do **not** run `pg_restore --clean` against live data. SQLite drill reports legacy unhashed entries separately and does not certify a live PostgreSQL restore.
8. Protect GitHub environment `production-release-gate` with owner approval, deployment branch restrictions and least-privilege Vercel token. Set variables `VERCEL_ROLLBACK_ENABLED=true`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`, and secret `VERCEL_TOKEN` only if the owner wants to activate it. Record the previous known-good **production** deployment ID before releasing; only enable workflow for backward-compatible migrations, and coordinate with any other deployment automation. Dispatch with candidate and previous IDs after promotion. It will refuse wrong project/alias, check three times before rollback, recheck alias immediately before mutation, and verify recovered readiness. Because provider alias changes are not atomically guarded by this script, do not promote another deployment concurrently. See the official [Vercel rollback endpoint](https://vercel.com/docs/rest-api/projects/point-production-traffic-to-a-previous-production-deployment-by-id) and [get alias endpoint](https://vercel.com/docs/rest-api/sdk/aliases/get-an-alias).
9. Run Playwright, view desktop/mobile layouts, run Lighthouse checks for LCP/CLS/TBT, validate TLS/Brotli on Cloudflare, load-test staging, and confirm rollback/recovery with the owner before approving production.
10. Open a pull request, include this audit and the CI evidence, then have the project owner approve and deploy.

## Local verification commands (Windows PowerShell)

From the project root, with a separate local test database:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt pytest responses
.\.venv\Scripts\python.exe -m pip install -e sdk
$env:TESTING = "true"
.\.venv\Scripts\python.exe -m pytest sdk/tests frontend/api/tests -q
node --test tests/production-readiness-ui.test.cjs
Set-Location frontend
npm ci
npm run build
Set-Location ..
```

Use separate terminal for local launch, with `TESTING=true` and a local `MLOPS_DB`, never the production DSN. Existing hosting settings are not needed for local SQLite tests.

## Compatibility notes

- Operator list retains `users` but now defaults to 50 results. Consumers must use `limit`/`offset` or the updated admin controls. Models retain `data` grouped by name; the pagination unit is model **version rows**, so merge groups between pages. Devices return an exact matching `total`, not a capped scan estimate.
- Dashboard paging deliberately caps expanded lists at ten API pages per browser view; status text exposes the cap and the device search filters loaded records. API allows paging beyond these view limits.
- This is a proposed engineering contribution, not a live release or certification of all 32 requirements.
