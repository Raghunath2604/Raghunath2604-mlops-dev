"""Tests for AWS STS session tokens, S3 GET presigned model downloads, and GDPR/DPDP S3 erasure."""

import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

import pytest

SERVER_DIR = Path(__file__).resolve().parents[1] / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

import resilience  # noqa: E402


@pytest.fixture
def client(monkeypatch):
    tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp_db.close()
    monkeypatch.setenv("TESTING", "true")
    monkeypatch.setenv("MLOPS_DB", tmp_db.name)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("S3_BUCKET", "mlopsde-artifacts-test")
    monkeypatch.setenv("S3_REGION", "us-east-1")
    monkeypatch.setenv("S3_ACCESS_KEY_ID", "AKIATESTEXAMPLE")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "test-secret-key-not-real")
    monkeypatch.setenv("AWS_SESSION_TOKEN", "sts-session-token-xyz")
    monkeypatch.delenv("S3_ENDPOINT_URL", raising=False)
    monkeypatch.delenv("R2_ACCOUNT_ID", raising=False)

    import api as api_mod

    monkeypatch.setattr(api_mod, "DB_PATH", Path(tmp_db.name))
    with api_mod.app.app_context():
        api_mod.init_db()
    with api_mod.app.test_client() as tc:
        yield tc, api_mod
    try:
        os.unlink(tmp_db.name)
    except OSError:
        pass


def test_presign_includes_sts_session_token(monkeypatch):
    monkeypatch.setenv("S3_BUCKET", "mlopsde-artifacts-test")
    monkeypatch.setenv("S3_REGION", "us-east-1")
    monkeypatch.setenv("S3_ACCESS_KEY_ID", "AKIATESTEXAMPLE")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "test-secret-key-not-real")
    monkeypatch.setenv("AWS_SESSION_TOKEN", "sts-temp-token-123")
    monkeypatch.delenv("S3_ENDPOINT_URL", raising=False)

    signed = resilience.presign_s3_url("models/t1/det/v1/all/m.onnx", method="GET", expires_in=300)
    assert signed is not None
    assert "X-Amz-Security-Token=sts-temp-token-123" in signed["upload_url"]
    assert "X-Amz-Signature=" in signed["upload_url"]


def test_delete_s3_prefix_rejects_unsafe_prefixes():
    with pytest.raises(ValueError):
        resilience.delete_s3_prefix("")
    with pytest.raises(ValueError):
        resilience.delete_s3_prefix("models/")


def test_delete_s3_prefix_paginates_and_deletes(monkeypatch):
    monkeypatch.setenv("S3_BUCKET", "mlopsde-artifacts-test")
    monkeypatch.setenv("S3_REGION", "us-east-1")
    monkeypatch.setenv("S3_ACCESS_KEY_ID", "AKIATESTEXAMPLE")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "test-secret-key-not-real")
    calls = []

    def fake_signed_req(method, object_key="", query_params=None, body=b"", timeout_s=10.0):
        calls.append((method, object_key, dict(query_params or [])))
        if method == "GET":
            qp = dict(query_params or [])
            if "continuation-token" not in qp:
                xml = (
                    b"<ListBucketResult><IsTruncated>true</IsTruncated>"
                    b"<NextContinuationToken>tok2</NextContinuationToken>"
                    b"<Contents><Key>models/t1/a.onnx</Key></Contents>"
                    b"<Contents><Key>models/other/should_skip.onnx</Key></Contents>"
                    b"</ListBucketResult>"
                )
            else:
                xml = (
                    b"<ListBucketResult><IsTruncated>false</IsTruncated>"
                    b"<Contents><Key>models/t1/b.onnx</Key></Contents>"
                    b"</ListBucketResult>"
                )
            return 200, xml
        return 204, b""

    with patch.object(resilience, "_s3_signed_request", side_effect=fake_signed_req):
        res = resilience.delete_s3_prefix("models/t1/")

    assert res == {"configured": True, "prefix": "models/t1/", "deleted": 2, "errors": 0}
    deleted_keys = [obj for m, obj, _ in calls if m == "DELETE"]
    assert deleted_keys == ["models/t1/a.onnx", "models/t1/b.onnx"]


def _csrf_headers(tc):
    c = tc.get_cookie("mlops_csrf")
    tok = c.value if c is not None else ""
    return {"X-CSRF-Token": tok} if tok else {}


def test_s3_presigned_model_download_redirect_json_unconfigured_and_namespace(client, monkeypatch):
    tc, api_mod = client
    reg = tc.post("/v1/auth/register", json={"email": "s3dl@example.com", "password": "StrongPassword!99"})
    assert reg.status_code in (200, 201), reg.get_data(as_text=True)
    headers = _csrf_headers(tc)

    # Register presigned S3 model via /v1/models/presign -> /v1/models/complete
    p = tc.post("/v1/models/presign", headers=headers, json={"name": "det-s3", "tag": "v1", "filename": "det.onnx", "size_bytes": 1024})
    assert p.status_code == 200, p.get_data(as_text=True)
    obj_key = p.get_json()["object_key"]

    c = tc.post(
        "/v1/models/complete",
        headers=headers,
        json={"name": "det-s3", "tag": "v1", "object_key": obj_key, "sha256": "a" * 64, "size_bytes": 1024},
    )
    assert c.status_code == 201, c.get_data(as_text=True)

    # 302 redirect path (default for curl / edge agents)
    r302 = tc.get("/v1/models/det-s3/v1/download", headers=headers)
    assert r302.status_code == 302
    assert obj_key in r302.headers["Location"]
    assert "X-Amz-Security-Token=sts-session-token-xyz" in r302.headers["Location"]
    assert r302.headers["X-MLOps-Storage"] == "s3_presigned"
    assert r302.headers["X-MLOps-SHA256"] == "a" * 64

    # JSON mode
    rjson = tc.get("/v1/models/det-s3/v1/download?format=json", headers=headers)
    assert rjson.status_code == 200
    body = rjson.get_json()
    assert body["storage"] == "s3_presigned"
    assert body["download_url"].startswith("https://s3.us-east-1.amazonaws.com/")

    # Cross-tenant object_key tampering blocked at download time
    with api_mod.app.app_context():
        db = api_mod.get_db()
        api_mod.db_query(
            db,
            "UPDATE models SET metadata=? WHERE name='det-s3' AND tag='v1'",
            (json.dumps({"storage": "s3_presigned", "object_key": "models/other_tenant/evil.onnx"}),),
            commit=True,
        )
    rforb = tc.get("/v1/models/det-s3/v1/download", headers=headers)
    assert rforb.status_code == 403

    # Unconfigured S3 returns 503
    monkeypatch.delenv("S3_BUCKET", raising=False)
    monkeypatch.delenv("S3_ACCESS_KEY_ID", raising=False)
    monkeypatch.delenv("S3_SECRET_ACCESS_KEY", raising=False)
    with api_mod.app.app_context():
        db = api_mod.get_db()
        api_mod.db_query(
            db,
            "UPDATE models SET metadata=? WHERE name='det-s3' AND tag='v1'",
            (json.dumps({"storage": "s3_presigned", "object_key": obj_key}),),
            commit=True,
        )
    r503 = tc.get("/v1/models/det-s3/v1/download", headers=headers)
    assert r503.status_code == 503
    assert r503.get_json()["code"] == "STORAGE_NOT_CONFIGURED"


def test_gdpr_account_delete_cleans_s3_prefixes_and_ring_buffer_rows(client):
    tc, api_mod = client
    reg = tc.post("/v1/auth/register", json={"email": "gdpr-s3@example.com", "password": "StrongPassword!99"})
    assert reg.status_code in (200, 201)
    headers = _csrf_headers(tc)

    # Register a device + ring buffer upload record
    dev = tc.post("/v1/devices/register", headers=headers, json={"name": "Dev GDPR"})
    assert dev.status_code in (200, 201), dev.get_data(as_text=True)
    dev_json = dev.get_json()
    dev_id = dev_json.get("device_id") or dev_json.get("id") or (dev_json.get("device") or {}).get("id")
    assert dev_id, dev_json
    pre = tc.post("/v1/active-learning/presign", headers=headers, json={"device_id": dev_id, "filename": "rb.tar.gz", "size_bytes": 512})
    assert pre.status_code == 200

    cleaned_prefixes = []

    def fake_del_prefix(prefix):
        cleaned_prefixes.append(prefix)
        return {"configured": True, "prefix": prefix, "deleted": 1, "errors": 0}

    with patch.object(api_mod, "delete_s3_prefix", side_effect=fake_del_prefix):
        d = tc.post("/v1/account/delete", headers=headers, json={"confirm": "DELETE", "password": "StrongPassword!99"})

    assert d.status_code == 200, d.get_data(as_text=True)
    payload = d.get_json()
    assert payload["deleted"] is True
    assert payload["storage_cleanup"]["models"]["deleted"] == 1
    assert payload["storage_cleanup"]["ring_buffers"]["deleted"] == 1
    assert any(p.startswith("models/") for p in cleaned_prefixes)
    assert any(p.startswith("ring-buffers/") for p in cleaned_prefixes)

    with api_mod.app.app_context():
        db = api_mod.get_db()
        cnt = api_mod.db_query(db, "SELECT COUNT(*) FROM ring_buffer_uploads", fetchone=True)
        assert int(cnt[0]) == 0
