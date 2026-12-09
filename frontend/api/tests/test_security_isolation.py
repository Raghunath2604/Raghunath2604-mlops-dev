import hashlib
import json
import os
import sys
import tempfile

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

os.environ["TESTING"] = "true"
if "DATABASE_URL" in os.environ:
    del os.environ["DATABASE_URL"]

import index

_tmp_sec_db = tempfile.NamedTemporaryFile(delete=False)
index.DB_PATH = _tmp_sec_db.name
from index import app, get_db, init_db


@pytest.fixture
def sec_client():
    app.config["TESTING"] = True
    index.DB_PATH = _tmp_sec_db.name
    with app.test_client() as client:
        with app.app_context():
            init_db()
            db = get_db()
            token_a = "tenant_a_secret_tok"
            token_b = "tenant_b_secret_tok"
            hash_a = hashlib.sha256(token_a.encode()).hexdigest()
            hash_b = hashlib.sha256(token_b.encode()).hexdigest()

            db.execute(
                "INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, ?, ?)",
                ("tenant_a_uid", hash_a, "a@example.com", "developer", "approved"),
            )
            db.execute(
                "INSERT OR IGNORE INTO api_keys (id, key_hash, name, role, approval_status) VALUES (?, ?, ?, ?, ?)",
                ("tenant_b_uid", hash_b, "b@example.com", "developer", "approved"),
            )
            db.execute(
                "INSERT OR IGNORE INTO devices (id, owner_id, hw_class, status, model_name, model_tag, drift_score) VALUES (?, ?, ?, ?, ?, ?, ?)",
                ("dev_tenant_a", "tenant_a_uid", "jetson_orin", "online", "yolov8n", "v1.0", 0.05),
            )
            if hasattr(db, "commit"):
                db.commit()
            client.token_a = token_a
            client.token_b = token_b
        yield client


def test_forged_cookie_and_bearer_admin_rejected(sec_client):
    sec_client.set_cookie("np_token", "admin")
    res_me = sec_client.get("/v1/auth/me")
    assert res_me.status_code == 401

    res_devs = sec_client.get("/v1/devices")
    assert res_devs.status_code == 401

    sec_client.delete_cookie("np_token")
    res_bearer_admin = sec_client.get("/v1/auth/me", headers={"Authorization": "Bearer admin"})
    assert res_bearer_admin.status_code == 401


def test_otp_and_mock_oauth_gated_outside_testing(sec_client):
    orig_testing = app.config.get("TESTING", True)
    try:
        app.config["TESTING"] = False
        res_otp = sec_client.post("/v1/auth/send-code", json={"email": "otp_prod@example.com"})
        assert res_otp.status_code == 200
        body_otp = json.loads(res_otp.data)
        assert "code" not in body_otp

        res_g = sec_client.post("/v1/auth/oauth/google", json={"email": "spoof@gmail.com"})
        assert res_g.status_code == 403

        res_gh = sec_client.post("/v1/auth/oauth/github", json={"username": "spoof"})
        assert res_gh.status_code == 403
    finally:
        app.config["TESTING"] = orig_testing


def test_forgot_and_reset_password_flow(sec_client):
    email = "reset_user@example.com"
    res_code = sec_client.post("/v1/auth/send-code", json={"email": email})
    assert res_code.status_code == 200
    otp_code = json.loads(res_code.data)["code"]
    res_verify = sec_client.post(
        "/v1/auth/verify-code",
        json={"email": email, "code": otp_code, "password": "OldPassword123!"},
    )
    assert res_verify.status_code == 200

    res_forgot = sec_client.post("/v1/auth/forgot-password", json={"email": email})
    assert res_forgot.status_code == 200
    forgot_data = json.loads(res_forgot.data)
    reset_token = forgot_data.get("reset_token") or forgot_data.get("code")
    assert reset_token

    res_reset = sec_client.post(
        "/v1/auth/reset-password",
        json={"email": email, "code": reset_token, "new_password": "NewPassword456!"},
    )
    assert res_reset.status_code == 200

    res_old = sec_client.post(
        "/v1/auth/login",
        json={"email": email, "password": "OldPassword123!"},
    )
    assert res_old.status_code == 401

    res_login = sec_client.post(
        "/v1/auth/login",
        json={"email": email, "password": "NewPassword456!"},
    )
    assert res_login.status_code == 200


def test_cross_tenant_isolation(sec_client):
    headers_b = {"Authorization": f"Bearer {sec_client.token_b}"}
    res_list = sec_client.get("/v1/devices", headers=headers_b)
    assert res_list.status_code == 200
    devs = json.loads(res_list.data).get("devices", [])
    assert not any(d.get("id") == "dev_tenant_a" for d in devs)

    res_del = sec_client.delete("/v1/devices/dev_tenant_a", headers=headers_b)
    assert res_del.status_code in (403, 404)

    res_rb = sec_client.post("/v1/devices/dev_tenant_a/rollback", headers=headers_b, json={})
    assert res_rb.status_code in (403, 404)

    res_sim = sec_client.get("/v1/simulation/status", headers=headers_b)
    assert res_sim.status_code == 200
    sim_devs = json.loads(res_sim.data).get("devices", [])
    assert not any(d.get("id") == "dev_tenant_a" for d in sim_devs)


def test_ssrf_webhook_rejected_and_dotfiles_blocked(sec_client):
    orig_testing = app.config.get("TESTING", True)
    try:
        app.config["TESTING"] = False
        headers_a = {"Authorization": f"Bearer {sec_client.token_a}"}
        for bad_url in ("http://169.254.169.254/latest/meta-data/", "http://127.0.0.1:8080/hook"):
            res_wh = sec_client.post("/v1/webhooks", headers=headers_a, json={"url": bad_url})
            assert res_wh.status_code == 400
    finally:
        app.config["TESTING"] = orig_testing

    assert sec_client.get("/.env.local").status_code in (403, 404)
    assert sec_client.get("/api/mlops.db").status_code in (403, 404)
