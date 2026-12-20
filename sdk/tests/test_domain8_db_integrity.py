"""Domain 8 tests: Database Architecture, SQL Copilot Safety & Data Integrity (items 85-96)."""

import hashlib
import io
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = Path(__file__).resolve().parents[1] / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

os.environ["TESTING"] = "true"
os.environ.pop("DATABASE_URL", None)
os.environ.pop("REDIS_URL", None)

import api as srv  # noqa: E402
import migrate  # noqa: E402
from copilot import SQLGuardrailError, validate_and_sanitize_readonly_sql  # noqa: E402


@pytest.fixture
def d8_env(monkeypatch):
    tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp.close()
    monkeypatch.setattr(srv, "DB_PATH", tmp.name)
    srv.app.config["TESTING"] = True
    with srv.app.app_context():
        srv.init_db()
        db = srv.get_db()
        adm_tok = "d8_admin_tok"
        usr_tok = "d8_user_tok"
        db.execute(
            "INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) VALUES (?, ?, ?, ?, ?, ?)",
            ("d8_admin", hashlib.sha256(adm_tok.encode()).hexdigest(), "d8admin@acme.io", "admin", "approved", 100),
        )
        db.execute(
            "INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) VALUES (?, ?, ?, ?, ?, ?)",
            ("d8_user", hashlib.sha256(usr_tok.encode()).hexdigest(), "d8user@acme.io", "developer", "approved", 100),
        )
        for i in range(6):
            db.execute(
                "INSERT OR REPLACE INTO devices (id, owner_id, name, hw_class, status, model_name, model_tag, drift_score) "
                "VALUES (?, 'd8_admin', ?, 'jetson_orin', 'online', 'd8-net', 'v1.0', 0.05)",
                (f"d8-dev-{i:02d}", f"Dev-{i:02d}"),
            )
        if hasattr(db, "commit"):
            db.commit()
    try:
        yield {
            "db_path": tmp.name,
            "adm": {"Authorization": f"Bearer {adm_tok}"},
            "usr": {"Authorization": f"Bearer {usr_tok}"},
        }
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


def test_sql_copilot_guardrails_and_limit_clamp(d8_env):
    # Items 85 & 86: block destructive SQL, comments, stacked statements, pg_sleep, auth tables; clamp LIMIT <= 100
    for bad in (
        "DROP TABLE devices",
        "DELETE FROM devices WHERE 1=1",
        "UPDATE devices SET status='offline'",
        "INSERT INTO devices (id) VALUES ('x')",
        "COPY devices TO '/tmp/x'",
        "SELECT pg_sleep(5)",
        "SELECT * FROM devices -- comment",
        "SELECT * FROM devices /* comment */",
        "SELECT id FROM devices; DROP TABLE devices",
        "SELECT id INTO tmp_tbl FROM devices",
        "SELECT * FROM api_keys",
        "SELECT * FROM tenant_api_keys",
    ):
        with pytest.raises(SQLGuardrailError):
            validate_and_sanitize_readonly_sql(bad)

    assert validate_and_sanitize_readonly_sql("SELECT id FROM devices").endswith("LIMIT 100")
    assert validate_and_sanitize_readonly_sql("SELECT id FROM devices LIMIT 9999").endswith("LIMIT 100")
    assert validate_and_sanitize_readonly_sql("SELECT id FROM devices LIMIT 10").endswith("LIMIT 10")

    with srv.app.test_client() as c:
        # Non-admin blocked from raw SQL
        r_na = c.post("/v1/copilot/query", headers=d8_env["usr"], json={"question": "show devices", "sql": "SELECT id FROM devices"})
        assert r_na.status_code == 403
        # Admin blocked by guardrail on malicious SQL
        r_bad = c.post("/v1/copilot/query", headers=d8_env["adm"], json={"question": "sleep", "sql": "SELECT pg_sleep(5)"})
        assert r_bad.status_code == 400 and r_bad.get_json()["code"] == "SQL_GUARDRAIL_BLOCKED"
        # Admin safe SELECT works with clamped limit
        r_ok = c.post("/v1/copilot/query", headers=d8_env["adm"], json={"question": "list", "sql": "SELECT id, owner_id FROM devices LIMIT 500"})
        assert r_ok.status_code == 200 and r_ok.get_json()["count"] >= 6


def test_composite_indexes_immutable_audit_triggers_and_pagination(d8_env):
    # Items 87, 89, 92, 93
    conn = sqlite3.connect(d8_env["db_path"])
    try:
        idxs = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()}
        for expected in (
            "idx_devices_owner_status",
            "idx_events_owner_device_ts",
            "idx_audit_owner_device_ts",
            "idx_deployments_owner_status_ts",
            "idx_models_owner_active",
        ):
            assert expected in idxs, f"Missing composite index {expected}"

        # Append-only audit_log triggers block UPDATE and DELETE
        conn.execute("INSERT INTO audit_log (id, owner_id, event_type, device_id, status, msg) VALUES ('aud_d8_1', 'd8_admin', 'TEST', 'd1', 'ok', 'hi')")
        conn.commit()
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute("UPDATE audit_log SET msg='tampered' WHERE id='aud_d8_1'")
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute("DELETE FROM audit_log WHERE id='aud_d8_1'")
    finally:
        conn.close()

    with srv.app.test_client() as c:
        # Cursor pagination on /v1/devices
        p1 = c.get("/v1/devices?limit=2", headers=d8_env["adm"]).get_json()
        assert len(p1["data"]) == 2 and p1["has_more"] is True and p1["next_cursor"]
        p2 = c.get(f"/v1/devices?limit=2&cursor={p1['next_cursor']}", headers=d8_env["adm"]).get_json()
        assert len(p2["data"]) == 2
        assert {d["id"] for d in p1["data"]}.isdisjoint({d["id"] for d in p2["data"]})

        # Schema boundary validation rejects bad payloads with 400 VALIDATION_ERROR
        r_bad_dev = c.post("/v1/devices/register", headers=d8_env["adm"], json={"name": ""})
        assert r_bad_dev.status_code == 400 and r_bad_dev.get_json()["code"] == "VALIDATION_ERROR"
        r_bad_dep = c.post("/v1/deployments", headers=d8_env["adm"], json={"model_name": "m", "strategy": "yolo"})
        assert r_bad_dep.status_code == 400 and r_bad_dep.get_json()["code"] == "VALIDATION_ERROR"

        # Cursor pagination on /v1/audit and /v1/deployments
        a_res = c.get("/v1/audit?limit=2", headers=d8_env["adm"])
        assert a_res.status_code == 200 and "next_cursor" in a_res.get_json() and "has_more" in a_res.get_json()
        d_res = c.get("/v1/deployments?limit=2", headers=d8_env["adm"])
        assert d_res.status_code == 200 and "next_cursor" in d_res.get_json() and "has_more" in d_res.get_json()


def test_soft_delete_recovery_window_and_retention_purge(d8_env):
    # Item 96: soft-delete -> hidden -> restore -> expired purge via /v1/admin/retention/run
    with srv.app.test_client() as c:
        up = c.post(
            "/v1/models",
            headers=d8_env["adm"],
            data={"name": "softdel-net", "tag": "v9.0", "format": "onnx", "variant": "all", "model": (io.BytesIO(b"\x08\x07ONNX_SOFTDEL"), "soft.onnx")},
            content_type="multipart/form-data",
        )
        assert up.status_code == 201

        r_del = c.delete("/v1/models/softdel-net/v9.0?recovery_days=14", headers=d8_env["adm"])
        assert r_del.status_code == 200 and r_del.get_json()["soft_deleted"] is True and r_del.get_json()["recovery_days"] == 14

        # Hidden from default list & download
        assert c.get("/v1/models/softdel-net", headers=d8_env["adm"]).status_code == 404
        assert c.get("/v1/models/softdel-net/v9.0/download", headers=d8_env["adm"]).status_code == 404

        # Restore brings it right back
        r_res = c.post("/v1/models/softdel-net/v9.0/restore", headers=d8_env["adm"])
        assert r_res.status_code == 200 and r_res.get_json()["status"] == "active"
        assert c.get("/v1/models/softdel-net", headers=d8_env["adm"]).status_code == 200

        # Soft-delete again, expire purge_after, and confirm retention job permanently purges
        assert c.delete("/v1/models/softdel-net/v9.0", headers=d8_env["adm"]).status_code == 200
        with srv.app.app_context():
            db = srv.get_db()
            db.execute("UPDATE models SET purge_after='2000-01-01 00:00:00' WHERE name='softdel-net' AND tag='v9.0'")
            if hasattr(db, "commit"):
                db.commit()
        r_ret = c.post("/v1/admin/retention/run", headers=d8_env["adm"], json={"retention_days": 90})
        assert r_ret.status_code == 200 and r_ret.get_json()["purged_models"] >= 1


def test_versioned_migrations_up_down_and_restore_drill(d8_env):
    # Items 91 & 95: tested up/down SQL migration runner + monthly restore drill verifier
    with tempfile.TemporaryDirectory() as td:
        mig_dir = Path(td)
        (mig_dir / "001_sample_up.sql").write_text("CREATE TABLE mig_test (id TEXT PRIMARY KEY, val TEXT);", encoding="utf-8")
        (mig_dir / "001_sample_down.sql").write_text("DROP TABLE IF EXISTS mig_test;", encoding="utf-8")
        db_file = str(Path(td) / "mig.db")
        assert migrate.run_up(sqlite_path=db_file, mig_dir=mig_dir) == ["001_sample"]
        assert migrate.status(sqlite_path=db_file, mig_dir=mig_dir)["pending"] == []
        assert migrate.run_down(1, sqlite_path=db_file, mig_dir=mig_dir) == ["001_sample"]
        assert migrate.status(sqlite_path=db_file, mig_dir=mig_dir)["applied"] == []

    # Restore drill on populated DB
    drill = subprocess.run(
        [sys.executable, str(REPO_ROOT / "scripts" / "restore-drill.py"), "--sqlite-src", d8_env["db_path"]],
        check=True,
        capture_output=True,
        text=True,
    )
    report = json.loads(drill.stdout)
    assert report["status"] == "passed" and report["integrity_check"] == "ok" and report["audit_log"]["triggers"] >= 2
