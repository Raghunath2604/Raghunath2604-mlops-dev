# mlopsde.me 5-Minute Incident Runbooks

All commands assume authenticated operator access and `MLOPS_API_URL=https://mlopsde.me/v1`.

## 1. DB Pool Exhaustion
**Symptoms:** `MlopsPgBouncerSaturationHigh`, `503` on `/readyz`, `remaining connection slots are reserved`.
1. Check `GET /v1/health/details` (admin) → verify `db_pooled`, `pg_pooler_mode`, `inflight_requests`.
2. Ensure `DATABASE_URL` points to the **pooled** host (`-pooler.` on Neon or `:6432` PgBouncer).
3. Verify no startup `options="-c statement_timeout=..."` was added to connection strings (rejected by Neon PgBouncer).
4. Kill idle-in-transaction backends if safe: `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state='idle in transaction' AND now() - state_change > interval '2 minutes';`
5. Scale `PG_POOL_MAX` / PgBouncer `DEFAULT_POOL_SIZE` or shed noisy tenant via rate limits; confirm `/readyz` returns `200`.

## 2. Compiler Queue Backlog
**Symptoms:** `MlopsCompileQueueBacklog`, `MlopsDeadLetterQueueNonZero`, `queue_pending > 20`.
1. Inspect `GET /v1/health/details` and `GET /v1/jobs/dlq` (admin).
2. Confirm worker service is healthy (`docker compose ps worker` or Render worker logs) and Redis is reachable.
3. Check whether a malformed ONNX/archive triggered repeated retries; reject offending job IDs rather than draining endlessly.
4. Scale worker replicas horizontally (stateless `job_queue` claims use `FOR UPDATE SKIP LOCKED` / atomic claim).
5. Replay transient failures from DLQ after upstream recovery and confirm `queue_pending` trends down.

## 3. Bad OTA Rollout
**Symptoms:** Fleet rollback rate `> 2%`, canary auto-paused, rising `drift_score` or crash loops.
1. Pause rollout immediately: `POST /v1/deployments/<id>/pause`.
2. Trigger atomic A/B rollback: `POST /v1/deployments/<id>/rollback` (devices revert locally in `<300ms` via symlink swap).
3. Confirm affected deployment status is `rolled_back` / `paused` and verify `GET /v1/audit` SHA-256 chain recorded actor + reason.
4. Do **not** resume until artifact passes `model_safety.validate_model_artifact()` and Ed25519 signature verification in staging.
5. Open a postmortem using [postmortem-template.md](postmortem-template.md).

## 4. Signing Key Rotation (`mlops-ctrl-v1` → `mlops-ctrl-v2`)
**Symptoms:** Planned quarterly rotation or suspected key exposure.
1. Generate a new non-exportable Ed25519 key in Vault Transit / GCP KMS / AWS KMS (`mlops-ctrl-v2`).
2. Add the new **public** key to the edge-agent trust bundle while retaining `v1` during the N-2 fleet rollout window.
3. Ship updated agent release (`release-agent.yml`) and wait until active fleet reports updated version.
4. Switch control plane env: `MLOPS_SIGNING_KEY_ID=mlops-ctrl-v2`, `MLOPS_REQUIRE_KMS=true`.
5. Verify `GET /v1/keys/public` reports `key_id: "mlops-ctrl-v2"` and `kms_backed: true`; revoke `v1` after grace window closes.
