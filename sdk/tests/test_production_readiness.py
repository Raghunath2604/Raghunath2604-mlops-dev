"""Regression and integration coverage for the production-readiness checklist."""
import hashlib
import os
import sys
from pathlib import Path

import pytest

SERVER_DIR = Path(__file__).resolve().parents[1] / "server"
sys.path.insert(0, str(SERVER_DIR))
os.environ.setdefault("TESTING", "true")
import api as srv  # noqa: E402


@pytest.fixture
def env(tmp_path, monkeypatch):
    monkeypatch.setattr(srv, "DB_PATH", str(tmp_path / "readiness.db"))
    monkeypatch.setitem(srv.app.config, "TESTING", True)
    monkeypatch.setitem(srv.app.config, "ENFORCE_RATE_LIMITS", False)
    with srv.app.app_context():
        srv.init_db()
        db = srv.get_db()
        for uid, role in (("readiness-admin", "admin"), ("readiness-user", "developer"), ("readiness-other", "developer")):
            db.execute(
                "INSERT INTO api_keys (id, key_hash, name, role, approval_status, device_limit) "
                "VALUES (?, ?, ?, ?, 'approved', 10000)",
                (uid, hashlib.sha256(uid.encode()).hexdigest(), f"{uid}@example.test", role),
            )
        db.commit()
    return {
        "admin": {"Authorization": "Bearer readiness-admin"},
        "user": {"Authorization": "Bearer readiness-user"},
    }


def test_admin_users_paged_search_and_batched_oauth(env, monkeypatch):
    with srv.app.app_context():
        db = srv.get_db()
        for i in range(8):
            uid = f"page-operator-{i:02d}"
            db.execute("INSERT INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, 'developer', 'approved')",
                       (uid, hashlib.sha256(uid.encode()).hexdigest(), f"{uid}@example.test"))
            db.execute("INSERT INTO oauth_accounts (id, user_id, provider, provider_user_id, email) VALUES (?, ?, 'github', ?, ?)",
                       (f"oauth-{i}", uid, f"provider-{i}", f"{uid}@example.test"))
        db.commit()
    queries = []
    original = srv.db_query

    def track(db, query, *args, **kwargs):
        queries.append(query)
        return original(db, query, *args, **kwargs)

    monkeypatch.setattr(srv, "db_query", track)
    with srv.app.test_client() as c:
        assert c.get("/v1/admin/users", headers=env["user"]).status_code == 403
        queries.clear()
        p1 = c.get("/v1/admin/users?limit=3&q=page-operator", headers=env["admin"]).get_json()
        assert p1["total"] == 8 and len(p1["users"]) == 3 and p1["has_more"]
        assert all(len(u["oauth_providers"]) == 1 for u in p1["users"])
        assert len([q for q in queries if "FROM oauth_accounts WHERE user_id" in q]) == 1
        assert any(" IN (" in q for q in queries if "FROM oauth_accounts WHERE user_id" in q)
        p2 = c.get("/v1/admin/users?limit=3&offset=3&q=page-operator", headers=env["admin"]).get_json()
        assert {u["id"] for u in p1["users"]}.isdisjoint(u["id"] for u in p2["users"])
        assert p2["total"] == 8
        assert c.get("/v1/admin/users?q=%25", headers=env["admin"]).get_json()["total"] == 0
        assert c.get("/v1/admin/users?q=%27%20OR%201%3D1", headers=env["admin"]).get_json()["total"] == 0
        assert c.get("/v1/admin/users?status=invalid", headers=env["admin"]).status_code == 400
        assert c.get("/v1/admin/users?limit=9999", headers=env["admin"]).get_json()["limit"] == 200


def test_filtered_device_pagination_does_not_lose_late_matches(env):
    with srv.app.app_context():
        db = srv.get_db()
        db.executemany(
            "INSERT INTO devices (id, owner_id, name, status, last_seen) VALUES (?, 'readiness-user', ?, 'online', CURRENT_TIMESTAMP)",
            [(f"aaa-{i:05d}", f"live {i}") for i in range(2020)],
        )
        for i in range(3):
            db.execute("INSERT INTO devices (id, owner_id, name, status, last_seen) VALUES (?, 'readiness-user', ?, 'online', '2000-01-01 00:00:00')",
                       (f"zzz-{i}", f"old node {i}"))
        db.execute("INSERT INTO devices (id, owner_id, name, status) VALUES ('zzz-other', 'readiness-other', 'old node other', 'offline')")
        db.commit()
    with srv.app.test_client() as c:
        p1 = c.get("/v1/devices?status=offline&limit=2", headers=env["user"]).get_json()
        assert p1["total"] == 3 and len(p1["data"]) == 2 and p1["has_more"]
        assert all(d["status"] == "offline" for d in p1["data"])
        p2 = c.get("/v1/devices?status=offline&limit=2&cursor=" + p1["next_cursor"], headers=env["user"]).get_json()
        assert p2["total"] == 3 and [d["id"] for d in p2["data"]] == ["zzz-2"]
        assert not p2["has_more"]
        offset = c.get("/v1/devices?status=offline&limit=1&offset=2", headers=env["user"]).get_json()
        assert [d["id"] for d in offset["data"]] == ["zzz-2"]
        assert c.get("/v1/devices?q=old%20node", headers=env["user"]).get_json()["total"] == 3


def test_model_version_pagination_preserves_groups_and_scope(env):
    with srv.app.app_context():
        db = srv.get_db()
        for i in range(5):
            db.execute("INSERT INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) VALUES (?, 'readiness-user', 'paging-model', ?, 'onnx', 'all', 42, ?, '{}')",
                       (f"paging-{i}", f"v{i}", "a" * 64))
        db.execute("INSERT INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) VALUES ('other-model', 'readiness-other', 'other-model', 'v1', 'onnx', 'all', 42, ?, '{}')", ("b" * 64,))
        db.commit()
    with srv.app.test_client() as c:
        ids = []
        offset = 0
        while offset is not None:
            response = c.get(f"/v1/models?limit=2&offset={offset}", headers=env["user"]).get_json()
            assert all(g["name"] == "paging-model" for g in response["data"])
            ids.extend(v["id"] for g in response["data"] for v in g["versions"])
            offset = response["next_offset"]
        assert len(ids) == len(set(ids)) == 5
        assert set(ids) == {f"paging-{i}" for i in range(5)}


def test_password_is_migrated_once_to_argon2id(env):
    password = "TestMigrationPass123!"
    old_hash = srv.bcrypt.hashpw(password.encode(), srv.bcrypt.gensalt(rounds=4)).decode()
    uid = "readiness-user"
    with srv.app.app_context():
        srv.db_query(srv.get_db(), "UPDATE api_keys SET password_hash=? WHERE id=?", (old_hash, uid), commit=True)
    def login(pw):
        with srv.app.test_client() as c:
            return c.post("/v1/auth/login", json={"email": "readiness-user@example.test", "password": pw})
    def stored():
        with srv.app.app_context():
            return srv.db_query(srv.get_db(), "SELECT password_hash FROM api_keys WHERE id=?", (uid,), fetchone=True)["password_hash"]
    assert login("wrong-password").status_code == 401
    assert stored() == old_hash
    assert login(password).status_code == 200
    new_hash = stored()
    assert new_hash.startswith("$argon2id$")
    assert srv._verify_password(password, new_hash)
    assert not srv._password_needs_upgrade(new_hash)
    assert login(password).status_code == 200
    assert stored() == new_hash


def test_production_cookie_secure_even_behind_http_proxy(env, monkeypatch):
    monkeypatch.setattr(srv, "_is_production_env", lambda: True)
    with srv.app.test_request_context("/", base_url="http://internal.example"):
        assert srv._is_secure_cookie_request()


def test_otel_exported_span_correlates_header_without_query_data(env, monkeypatch):
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import SimpleSpanProcessor
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
    provider = TracerProvider()
    exporter = InMemorySpanExporter()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    monkeypatch.setattr(srv, "_OTEL_TRACER", provider.get_tracer("readiness-test"))
    trace_id = "4bf92f3577b34da6a3ce929d0e0e4736"
    try:
        with srv.app.test_client() as c:
            res = c.get("/v1/health?secret=never-export-this", headers={"traceparent": f"00-{trace_id}-00f067aa0ba902b7-01"})
        assert res.status_code == 200
        spans = exporter.get_finished_spans()
        assert len(spans) == 1
        span = spans[0]
        assert f"{span.context.trace_id:032x}" == trace_id == res.headers["X-Trace-Id"]
        assert f"{span.context.span_id:016x}" == res.headers["traceparent"].split("-")[2]
        assert span.attributes["http.route"] == "/v1/health"
        assert span.attributes["http.response.status_code"] == 200
        assert "never-export-this" not in str(span.attributes)
    finally:
        provider.shutdown()


def test_prometheus_histogram_has_cumulative_buckets(env):
    with srv.app.test_client() as c:
        c.get("/v1/health")
        text = c.get("/v1/metrics", headers=env["user"]).get_data(as_text=True)
    buckets = [int(line.rsplit(" ", 1)[1]) for line in text.splitlines() if line.startswith("mlops_http_request_duration_seconds_bucket{")]
    count = int(next(line.split()[-1] for line in text.splitlines() if line.startswith("mlops_http_request_duration_seconds_count ")))
    assert buckets and buckets == sorted(buckets)
    assert count == buckets[-1] and count >= 1


def test_server_mirror_parity():
    root = Path(__file__).resolve().parents[2]
    for name in ("api.py", "billing.py", "ota_crypto.py", "copilot.py", "email_service.py", "resilience.py", "model_safety.py", "validators.py"):
        mirror = "index.py" if name == "api.py" else name
        assert (root / "sdk/server" / name).read_bytes() == (root / "frontend/api" / mirror).read_bytes()


def test_production_never_falls_back_to_sqlite(env, monkeypatch):
    monkeypatch.setattr(srv, "_is_production_env", lambda: True)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with srv.app.test_client() as c:
        assert c.get("/readyz").status_code == 503
    monkeypatch.setenv("DATABASE_URL", "postgresql://not-a-real-database")
    def unavailable(_url):
        raise RuntimeError("Simulated unavailable database")
    monkeypatch.setattr(srv, "_get_pg_pool", unavailable)
    with srv.app.test_client() as c:
        response = c.get("/readyz")
        assert response.status_code == 503 and response.get_json()["ready"] is False


def test_production_bootstrap_has_no_public_default(monkeypatch):
    monkeypatch.setattr(srv, "_is_production_env", lambda: True)
    monkeypatch.delenv("ADMIN_BOOTSTRAP_PASSWORD", raising=False)
    a, b = srv._admin_bootstrap_password(), srv._admin_bootstrap_password()
    assert a != b and len(a) >= 32 and a != "demo1234"
    monkeypatch.setenv("ADMIN_BOOTSTRAP_PASSWORD", "Weak")
    with pytest.raises(ValueError):
        srv._admin_bootstrap_password()


def test_release_gate_never_rolls_back_healthy_or_unrelated_release():
    import importlib.util
    script = Path(__file__).resolve().parents[2] / "scripts/guarded_vercel_rollback.py"
    spec = importlib.util.spec_from_file_location("release_guard", script)
    gate = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gate)
    calls = []
    current = ["dpl_new"]
    def api(method, path):
        calls.append((method, path))
        if method == "POST":
            current[0] = "dpl_old"
        return {"projectId": "prj_test", "deploymentId": current[0]}
    args = dict(project="prj_test", candidate="dpl_new", previous="dpl_old", api=api, sleep=lambda _: None)
    assert gate.guarded_rollback(**args, health=lambda: True) == "healthy"
    assert not any(m == "POST" for m, _ in calls)
    current[0] = "dpl_unrelated"
    with pytest.raises(RuntimeError):
        gate.guarded_rollback(**args, health=lambda: False)
    assert not any(m == "POST" for m, _ in calls)
    current[0] = "dpl_new"
    outcomes = iter([False, False, False, True])
    assert gate.guarded_rollback(**args, health=lambda: next(outcomes)) == "rolled_back"
    assert [p for m, p in calls if m == "POST"] == ["/v1/projects/prj_test/rollback/dpl_old"]


def test_heartbeat_checks_peer_convergence_once_for_multiple_deployments(env, monkeypatch):
    with srv.app.app_context():
        db = srv.get_db()
        for uid in ("ready-node", "peer-node"):
            db.execute("INSERT INTO devices (id, owner_id, name, hw_class, status, model_name, model_tag) "
                       "VALUES (?, 'readiness-user', ?, 'jetson_orin', 'online', 'test-model', 'v2')", (uid, uid))
        for i, target in enumerate(("all", "all", "jetson_orin")):
            db.execute("INSERT INTO deployments (id, owner_id, model_name, model_tag, status, stage, total_stages, target, stages) "
                       "VALUES (?, 'readiness-user', 'test-model', 'v2', 'running', 1, 1, ?, '{}')", (f"convergence-{i}", target))
        db.commit()
    reads = []
    original = srv.db_query
    def track(db, query, *args, **kwargs):
        if "AS fleet_unready" in query:
            reads.append(query)
        return original(db, query, *args, **kwargs)
    monkeypatch.setattr(srv, "db_query", track)
    with srv.app.test_client() as c:
        r = c.post("/v1/devices/ready-node/heartbeat", headers=env["user"], json={"model_name": "test-model", "model_tag": "v2"})
        assert r.status_code == 200, r.get_json()
    assert len(reads) == 1
    with srv.app.app_context():
        rows = srv.db_query(srv.get_db(), "SELECT status FROM deployments WHERE id LIKE 'convergence-%'", fetchall=True)
        assert len(rows) == 3 and all(r["status"] == "completed" for r in rows)


def test_restore_drill_detects_modified_hashed_audit_row_and_includes_wal(tmp_path):
    import importlib.util
    import sqlite3
    script = Path(__file__).resolve().parents[2] / "scripts/restore-drill.py"
    spec = importlib.util.spec_from_file_location("restore_drill", script)
    drill = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(drill)
    src = tmp_path / "wal.db"
    with sqlite3.connect(src) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("CREATE TABLE audit_log (id TEXT, owner_id TEXT, event_type TEXT, device_id TEXT, model_name TEXT, model_tag TEXT, status TEXT, msg TEXT, created_at TEXT, prev_hash TEXT, entry_hash TEXT)")
        prev = "0" * 64
        created = "2026-01-01 00:00:00.000001"
        digest = hashlib.sha256(f"{prev}|owner|event||||success|original|{created}".encode()).hexdigest()
        db.execute("INSERT INTO audit_log VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                   ("a", "owner", "event", "", "", "", "success", "original", created, prev, digest))
        db.commit()
        report = drill.run_sqlite_drill(str(src))
        assert report["status"] == "passed" and report["audit_log"]["chain_valid"] is True
        assert report["row_counts"]["audit_log"] == 1
        db.execute("UPDATE audit_log SET msg='tampered'")
        db.commit()
        report = drill.run_sqlite_drill(str(src))
        assert report["status"] == "failed" and report["audit_log"]["invalid_rows"] == 1


def test_remote_backup_requires_bucket_configuration(tmp_path):
    import subprocess
    script = Path(__file__).resolve().parents[2] / "scripts/backup-postgres-pitr.sh"
    env = os.environ.copy()
    env.update(DATABASE_URL="postgresql://fake.invalid/test", BACKUP_REQUIRE_REMOTE="1", BACKUP_DIR=str(tmp_path))
    env.pop("BACKUP_S3_BUCKET", None)
    import shutil
    bash = shutil.which("bash")
    assert bash, "Bash is required for this backup test"
    result = subprocess.run([bash, script.as_posix()], env=env, capture_output=True, timeout=10)
    assert result.returncode != 0
    assert b"BACKUP_S3_BUCKET is required" in result.stderr
