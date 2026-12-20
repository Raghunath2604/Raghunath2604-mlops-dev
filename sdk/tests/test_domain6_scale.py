"""Domain 6 tests: Control Plane Backend & Edge Fleet Scale (items 61-72)."""

import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

import pytest

SERVER_DIR = Path(__file__).resolve().parents[1] / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

os.environ["TESTING"] = "true"
os.environ.pop("DATABASE_URL", None)
os.environ.pop("REDIS_URL", None)

import api as srv  # noqa: E402
from resilience import CircuitBreaker, CircuitOpenError, compute_backoff_seconds, presign_s3_url  # noqa: E402


@pytest.fixture
def d6_env(monkeypatch):
    tmp = tempfile.NamedTemporaryFile(delete=False)
    tmp.close()
    monkeypatch.setattr(srv, "DB_PATH", tmp.name)
    srv.app.config["TESTING"] = True
    srv.app.config["ENFORCE_RATE_LIMITS"] = False
    srv._draining = False
    with srv.app.app_context():
        srv.init_db()
        db = srv.get_db()
        tok = "d6_owner_secret_tok"
        tok_dev = "mlops_dev_d6_scoped_tok"
        tok_hash = hashlib.sha256(tok.encode()).hexdigest()
        dev_hash = hashlib.sha256(tok_dev.encode()).hexdigest()
        db.execute(
            "INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) VALUES (?, ?, ?, ?, ?, ?)",
            ("d6_tenant", tok_hash, "d6@acme.io", "admin", "approved", 50),
        )
        db.execute(
            "INSERT OR REPLACE INTO tenant_api_keys (id, tenant_id, key_hash, prefix, name, token_type, scopes, revoked) "
            "VALUES (?, ?, ?, ?, ?, 'device', ?, 0)",
            ("tk_d6_dev", "d6_tenant", dev_hash, "mlops_dev_d6", "edge-cam", json.dumps(["agent:heartbeat", "agent:sync", "samples:write", "models:read"])),
        )
        db.execute(
            "INSERT OR REPLACE INTO devices (id, owner_id, name, hw_class, status, model_name, model_tag, drift_score) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            ("d6-dev-1", "d6_tenant", "Edge-1", "jetson_orin", "online", "yolov8n", "v1.0", 0.05),
        )
        db.execute(
            "INSERT OR REPLACE INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("m_d6_1", "d6_tenant", "d6-net", "v1.0", "onnx", "all", 1024, "a" * 64, "{}"),
        )
        if hasattr(db, "commit"):
            db.commit()
    try:
        yield {"owner_hdr": {"Authorization": f"Bearer {tok}"}, "dev_hdr": {"Authorization": f"Bearer {tok_dev}"}}
    finally:
        srv._draining = False
        srv.app.config["ENFORCE_RATE_LIMITS"] = False
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


def test_stateless_maintenance_pgbouncer_detect_and_health_drain(d6_env):
    # Item 61: zero in-memory _DEMO_IP_HITS / _maintenance_mode globals; persisted in system_config
    assert not hasattr(srv, "_DEMO_IP_HITS")
    assert not hasattr(srv, "_maintenance_mode")
    with srv.app.test_client() as c:
        r_on = c.post("/v1/admin/maintenance", headers=d6_env["owner_hdr"], json={"enabled": True})
        assert r_on.status_code == 200 and r_on.get_json()["maintenance_mode"] is True
        r_ov = c.get("/v1/admin/overview", headers=d6_env["owner_hdr"])
        assert r_ov.status_code == 200 and r_ov.get_json()["overview"]["maintenance_mode"] is True
        r_off = c.post("/v1/admin/maintenance", headers=d6_env["owner_hdr"], json={"enabled": False})
        assert r_off.status_code == 200 and r_off.get_json()["maintenance_mode"] is False

        # Item 62: PgBouncer / Supavisor URL auto-detection
        assert srv._is_pgbouncer_transaction_pool("postgresql://u:p@aws-0-us.pooler.supabase.com:6543/postgres") is True
        assert srv._is_pgbouncer_transaction_pool("postgresql://u:p@pgbouncer:6432/mlops") is True
        assert srv._is_pgbouncer_transaction_pool("postgresql://u:p@db.internal:5432/mlops") is False

        # Item 71: Graceful SIGTERM draining returns 503 on /v1/health & mutating routes
        r_det = c.get("/v1/health/details", headers=d6_env["owner_hdr"])
        assert r_det.status_code == 200
        assert "circuit_breakers" in r_det.get_json()
        srv._draining = True
        assert c.get("/v1/health").status_code == 503
        assert c.get("/v1/devices", headers=d6_env["owner_hdr"]).status_code == 503
        srv._draining = False
        assert c.get("/v1/health").status_code == 200


def test_manifest_hash_caching_and_idempotency(d6_env):
    # Items 63 & 67: manifest_hash ETag unchanged short-circuit + deployment/heartbeat idempotency
    with srv.app.test_client() as c:
        r_s1 = c.get("/v1/sync?device_id=d6-dev-1&model_name=yolov8n&model_tag=v1.0", headers=d6_env["dev_hdr"])
        assert r_s1.status_code == 200
        m_hash = r_s1.get_json()["manifest_hash"]
        assert m_hash and r_s1.headers.get("ETag") == f'"{m_hash}"'

        r_s2 = c.get(f"/v1/sync?device_id=d6-dev-1&model_name=yolov8n&model_tag=v1.0&manifest_hash={m_hash}", headers=d6_env["dev_hdr"])
        assert r_s2.status_code == 200
        assert r_s2.get_json()["unchanged"] is True

        # Idempotent heartbeat replay returns cached response with X-Idempotency-Replayed: true
        hb_hdr = {**d6_env["dev_hdr"], "Idempotency-Key": "hb-idem-001"}
        r_h1 = c.post("/v1/devices/d6-dev-1/heartbeat", headers=hb_hdr, json={"drift_score": 0.11, "latency_ms": 9.2})
        assert r_h1.status_code == 200
        r_h2 = c.post("/v1/devices/d6-dev-1/heartbeat", headers=hb_hdr, json={"drift_score": 0.99, "latency_ms": 99.0})
        assert r_h2.status_code == 200
        assert r_h2.headers.get("X-Idempotency-Replayed") == "true"

        # Idempotent deployment trigger returns exact same deployment id
        dep_hdr = {**d6_env["owner_hdr"], "Idempotency-Key": "dep-idem-abc"}
        r_d1 = c.post("/v1/deployments", headers=dep_hdr, json={"model_name": "d6-net", "model_tag": "v1.0", "target": "d6-dev-1"})
        assert r_d1.status_code == 201
        r_d2 = c.post("/v1/deployments", headers=dep_hdr, json={"model_name": "d6-net", "model_tag": "v1.0", "target": "d6-dev-1"})
        assert r_d2.status_code == 201
        assert r_d2.headers.get("X-Idempotency-Replayed") == "true"
        assert r_d1.get_json()["data"]["id"] == r_d2.get_json()["data"]["id"]


def test_async_job_queue_exponential_backoff_and_dlq_retry(d6_env, monkeypatch):
    # Items 65 & 66: async compile queue, webhook delivery retry -> DLQ promotion -> retry recovery
    with srv.app.test_client() as c:
        r_cmp = c.post("/v1/compiler/compile?async=1", headers=d6_env["owner_hdr"], json={"model_name": "d6-net", "precision": "int8", "file_size": 1024})
        assert r_cmp.status_code == 202
        cmp_job_id = r_cmp.get_json()["job_id"]
        r_proc = c.post("/v1/jobs/process", headers=d6_env["owner_hdr"], json={"max_jobs": 5})
        assert r_proc.status_code == 200 and r_proc.get_json()["completed"] >= 1
        jobs = c.get("/v1/jobs?status=completed", headers=d6_env["owner_hdr"]).get_json()["jobs"]
        assert any(j["id"] == cmp_job_id and j["result"]["status"] == "manifest_ready" for j in jobs)

        # Backoff grows exponentially
        assert compute_backoff_seconds(3, base=5.0, cap=300.0, jitter=0.0) > compute_backoff_seconds(1, base=5.0, cap=300.0, jitter=0.0)

        # Enqueue a failing webhook job with max_attempts=2, drive it to DLQ, inspect, and retry
        with srv.app.app_context():
            db = srv.get_db()
            bad_jid = srv._enqueue_job(
                db,
                "d6_tenant",
                "webhook_delivery",
                {"url": "http://127.0.0.1:9/dead", "event_type": "deploy", "payload": {"msg": "boom"}},
                max_attempts=2,
            )
        r_p1 = c.post("/v1/jobs/process", headers=d6_env["owner_hdr"], json={"max_jobs": 5})
        assert r_p1.status_code == 200 and r_p1.get_json()["retried"] == 1
        # Fast-forward next_run_at so attempt #2 executes immediately and enters DLQ
        with srv.app.app_context():
            db = srv.get_db()
            db.execute("UPDATE job_queue SET next_run_at=0 WHERE id=?", (bad_jid,))
            if hasattr(db, "commit"):
                db.commit()
        r_p2 = c.post("/v1/jobs/process", headers=d6_env["owner_hdr"], json={"max_jobs": 5})
        assert r_p2.status_code == 200 and r_p2.get_json()["dead"] == 1
        dlq = c.get("/v1/jobs/dlq", headers=d6_env["owner_hdr"]).get_json()["dlq"]
        assert any(j["id"] == bad_jid for j in dlq)

        # Retry resets job back to pending
        r_rt = c.post(f"/v1/jobs/{bad_jid}/retry", headers=d6_env["owner_hdr"])
        assert r_rt.status_code == 200 and r_rt.get_json()["status"] == "pending"


def test_presigned_s3_uploads_and_strict_body_caps(d6_env, monkeypatch):
    # Items 68 & 69: SigV4 presigned URLs for R2/S3 (500 MB ring buffer + 2 GB models) & 256 KB heartbeat cap
    with srv.app.test_client() as c:
        # Unconfigured S3/R2 returns honest 503 STORAGE_NOT_CONFIGURED
        for k in ("S3_BUCKET", "R2_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"):
            monkeypatch.delenv(k, raising=False)
        r_no_s3 = c.post("/v1/active-learning/presign", headers=d6_env["dev_hdr"], json={"device_id": "d6-dev-1", "size_bytes": 1024})
        assert r_no_s3.status_code == 503 and r_no_s3.get_json()["code"] == "STORAGE_NOT_CONFIGURED"

        # Configure R2/S3 creds -> valid SigV4 URL generated (pure stdlib, zero boto3)
        monkeypatch.setenv("S3_ENDPOINT_URL", "https://acct123.r2.cloudflarestorage.com")
        monkeypatch.setenv("S3_BUCKET", "mlops-edge-buffers")
        monkeypatch.setenv("S3_ACCESS_KEY_ID", "AKIAEXAMPLEKEY")
        monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "secret-example-key")
        monkeypatch.setenv("S3_REGION", "auto")

        r_pre = c.post(
            "/v1/active-learning/presign",
            headers=d6_env["dev_hdr"],
            json={"device_id": "d6-dev-1", "filename": "wal_flush.tar.gz", "size_bytes": 100 * 1024 * 1024},
        )
        assert r_pre.status_code == 200
        pre = r_pre.get_json()
        assert "X-Amz-Signature=" in pre["upload_url"] and "acct123.r2.cloudflarestorage.com" in pre["upload_url"]

        r_comp = c.post(
            "/v1/active-learning/complete",
            headers=d6_env["dev_hdr"],
            json={"upload_id": pre["upload_id"], "sha256": "b" * 64, "size_bytes": 100 * 1024 * 1024},
        )
        assert r_comp.status_code == 201

        # Reject >500 MB ring buffer and >2 GB model presigns
        assert c.post("/v1/active-learning/presign", headers=d6_env["dev_hdr"], json={"device_id": "d6-dev-1", "size_bytes": 501 * 1024 * 1024}).status_code == 413
        assert c.post("/v1/models/presign", headers=d6_env["owner_hdr"], json={"name": "big-net", "filename": "m.onnx", "size_bytes": 2 * 1024 * 1024 * 1024 + 1}).status_code == 413

        # Device token cannot presign model uploads
        assert c.post("/v1/models/presign", headers=d6_env["dev_hdr"], json={"name": "big-net", "filename": "m.onnx", "size_bytes": 1024}).status_code == 403
        # Owner can presign 2 GB ONNX upload
        r_mpre = c.post("/v1/models/presign", headers=d6_env["owner_hdr"], json={"name": "big-net", "tag": "v2.0", "filename": "big.onnx", "size_bytes": 2 * 1024 * 1024 * 1024})
        assert r_mpre.status_code == 200 and "X-Amz-Signature=" in r_mpre.get_json()["upload_url"]

        # Item 69: 256 KB cap enforced on heartbeats
        oversized = json.dumps({"device_id": "d6-dev-1", "pad": "x" * (300 * 1024)})
        r_big_hb = c.post("/v1/devices/d6-dev-1/heartbeat", headers={**d6_env["dev_hdr"], "Content-Type": "application/json"}, data=oversized)
        assert r_big_hb.status_code == 413 and r_big_hb.get_json()["code"] == "PAYLOAD_TOO_LARGE"


def test_per_device_token_bucket_rate_limit_and_circuit_breaker(d6_env, monkeypatch):
    # Item 70: per-device token-bucket isolates noisy edge device with 429
    monkeypatch.setenv("RATE_LIMIT_DEVICE_PER_MIN", "3")
    monkeypatch.setenv("RATE_LIMIT_DEVICE_BURST", "2")
    monkeypatch.setenv("RATE_LIMIT_TENANT_PER_MIN", "600")
    srv.app.config["ENFORCE_RATE_LIMITS"] = True
    with srv.app.test_client() as c:
        assert c.post("/v1/devices/d6-dev-1/heartbeat", headers=d6_env["dev_hdr"], json={"drift_score": 0.05}).status_code == 200
        assert c.post("/v1/devices/d6-dev-1/heartbeat", headers=d6_env["dev_hdr"], json={"drift_score": 0.05}).status_code == 200
        r429 = c.post("/v1/devices/d6-dev-1/heartbeat", headers=d6_env["dev_hdr"], json={"drift_score": 0.05})
        assert r429.status_code == 429 and r429.get_json()["scope"] == "device" and r429.headers.get("Retry-After")

        # Separate device inside same tenant is NOT blocked by noisy d6-dev-1
        r_other = c.get("/v1/sync?device_id=d6-dev-other", headers=d6_env["dev_hdr"])
        assert r_other.status_code != 429

    # Item 72: Circuit breaker opens after threshold and rejects fast without hitting upstream
    br = CircuitBreaker("unit_test_upstream", failure_threshold=2, reset_timeout_s=30.0)
    calls = {"n": 0}

    def fail():
        calls["n"] += 1
        raise RuntimeError("boom")

    with pytest.raises(RuntimeError):
        br.call(fail)
    with pytest.raises(RuntimeError):
        br.call(fail)
    assert br.snapshot()["state"] == "open"
    with pytest.raises(CircuitOpenError):
        br.call(fail)
    assert calls["n"] == 2
