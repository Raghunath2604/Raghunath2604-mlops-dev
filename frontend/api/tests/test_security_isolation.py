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


def test_session_and_ed25519_secrets_ignore_vercel_seed_and_persist(sec_client, monkeypatch):
    monkeypatch.setenv("MLOPS_DB", _tmp_sec_db.name)
    monkeypatch.delenv("MLOPS_SESSION_SECRET", raising=False)
    monkeypatch.delenv("MLOPS_ED25519_PRIVATE_KEY", raising=False)
    monkeypatch.setenv("VERCEL_PROJECT_ID", "predictable-public-proj-id")

    sec1 = index._get_session_secret()
    sec2 = index._get_session_secret()
    assert sec1 == sec2
    assert sec1 != hashlib.sha256(b"mlops-sess-v2:predictable-public-proj-id").digest()

    from ota_crypto import load_or_create_signing_key
    _, pub1 = load_or_create_signing_key()
    _, pub2 = load_or_create_signing_key()
    assert pub1 == pub2 and len(pub1) >= 40


def test_auth_cookies_use_samesite_lax_not_strict(sec_client):
    res = sec_client.post("/v1/auth/send-code", json={"email": "laxcheck@example.com"})
    code = json.loads(res.data)["code"]
    res_v = sec_client.post(
        "/v1/auth/verify-code",
        json={"email": "laxcheck@example.com", "code": code, "password": "LaxPassword123!"},
    )
    assert res_v.status_code == 200
    cookie_hdrs = [v for k, v in res_v.headers.items() if k.lower() == "set-cookie" and "np_token=" in v]
    assert cookie_hdrs
    assert "SameSite=Lax" in cookie_hdrs[0]
    assert "SameSite=Strict" not in cookie_hdrs[0]


def test_simulation_mutations_forbidden_for_clients_outside_testing(sec_client):
    orig_testing = app.config.get("TESTING", True)
    headers_a = {"Authorization": f"Bearer {sec_client.token_a}"}
    try:
        app.config["TESTING"] = False
        for route in ("/v1/simulation/start", "/v1/simulation/stop", "/v1/simulation/drift", "/v1/simulation/disconnect"):
            res = sec_client.post(route, headers=headers_a, json={})
            assert res.status_code == 403
    finally:
        app.config["TESTING"] = orig_testing


def test_device_rollback_queues_real_deployment_manifest_for_hardware(sec_client):
    headers_a = {"Authorization": f"Bearer {sec_client.token_a}"}
    r_hb = sec_client.post(
        "/v1/agent/heartbeat",
        headers=headers_a,
        json={
            "device_id": "dev_tenant_a",
            "model_name": "yolov8n",
            "model_tag": "v2.0",
            "ram_mb": 512.0,
            "cpu_pct": 18.0,
            "active_slot": "B",
        },
    )
    assert r_hb.status_code == 200

    r_rb = sec_client.post(
        "/v1/devices/dev_tenant_a/rollback",
        headers=headers_a,
        json={"model_name": "yolov8n", "model_tag": "v1.0-baseline"},
    )
    assert r_rb.status_code == 200
    rb_data = json.loads(r_rb.data)
    assert rb_data.get("rollback_queued") is True
    assert rb_data.get("deployment_id", "").startswith("dep_rb_")

    # Real hardware daemon syncing its reported v2.0 receives the queued v1.0-baseline rollback manifest
    r_sync = sec_client.get("/v1/sync?device_id=dev_tenant_a&model_name=yolov8n&model_tag=v2.0", headers=headers_a)
    assert r_sync.status_code == 200
    s_data = json.loads(r_sync.data)
    assert s_data.get("deployment") is not None
    assert s_data["deployment"]["id"] == rb_data["deployment_id"]
    assert s_data["deployment"]["model_tag"] == "v1.0-baseline"
    assert s_data["config"].get("force_rollback") is True


def test_demo_token_never_resolves_to_admin_even_on_legacy_db(sec_client):
    res = sec_client.get("/v1/auth/session", headers={"Authorization": "Bearer demo"})
    assert res.status_code == 200
    data = json.loads(res.data)
    assert data.get("authenticated") is True
    assert data["user"]["id"] == "key_demo"
    assert data["user"]["is_admin"] is False
    assert data["user"]["role"] != "admin"


def test_demo_token_is_readonly_and_rate_limited(sec_client, monkeypatch):
    demo_hdrs = {"Authorization": "Bearer demo"}
    # Read-only sandbox queries work
    assert sec_client.get("/v1/devices", headers=demo_hdrs).status_code == 200
    # Mutating endpoints are strictly blocked under public key="demo"
    assert sec_client.post("/v1/devices", headers=demo_hdrs, json={"name": "evil", "hw_class": "rpi5"}).status_code == 403
    assert sec_client.post("/v1/deployments", headers=demo_hdrs, json={"model_name": "m", "model_tag": "v1"}).status_code == 403
    assert sec_client.post("/v1/webhooks", headers=demo_hdrs, json={"url": "https://example.com/hook"}).status_code == 403
    assert sec_client.delete("/v1/devices/dev_tenant_a", headers=demo_hdrs).status_code == 403
    # Per-IP stateless token-bucket limit returns 429 outside TESTING
    orig_testing = app.config.get("TESTING", True)
    try:
        app.config["TESTING"] = False
        with app.app_context():
            db = get_db()
            db.execute("DELETE FROM rate_limit_buckets WHERE bucket_key LIKE 'demo:ip:%'")
            if hasattr(db, "commit"):
                db.commit()
        monkeypatch.setattr(index, "_DEMO_RATE_LIMIT_PER_MIN", 2)
        assert sec_client.get("/v1/devices", headers=demo_hdrs).status_code == 200
        assert sec_client.get("/v1/devices", headers=demo_hdrs).status_code == 200
        r429 = sec_client.get("/v1/devices", headers=demo_hdrs)
        assert r429.status_code == 429
        assert r429.headers.get("Retry-After") == "60"
    finally:
        app.config["TESTING"] = orig_testing
        with app.app_context():
            db = get_db()
            db.execute("DELETE FROM rate_limit_buckets WHERE bucket_key LIKE 'demo:ip:%'")
            if hasattr(db, "commit"):
                db.commit()


def test_www_canonical_301_redirect_and_health_no_store(sec_client):
    r = sec_client.get("/pricing?utm=test", headers={"Host": "www.mlopsde.me"}, follow_redirects=False)
    assert r.status_code == 301
    assert r.headers.get("Location") == "https://mlopsde.me/pricing?utm=test"

    rh = sec_client.get("/v1/health")
    assert rh.status_code == 200
    assert "no-store" in (rh.headers.get("Cache-Control") or "")
    assert json.loads(rh.data)["status"] == "ok"


def test_real_test_inference_and_billing_fallback_and_non_admin_register(sec_client):
    headers_a = {"Authorization": f"Bearer {sec_client.token_a}"}
    # 1. Live registered agent returns actual telemetry rather than hardcoded surface-defect stub
    sec_client.post(
        "/v1/agent/heartbeat",
        headers=headers_a,
        json={
            "device_id": "dev_tenant_a",
            "model_name": "yolov8n",
            "model_tag": "v1.0",
            "p50_latency_ms": 14.5,
            "fps": 68.9,
            "drift_score": 0.12,
            "active_slot": "B",
            "ram_mb": 420.0,
            "cpu_pct": 22.0,
        },
    )
    r_inf = sec_client.post("/v1/devices/dev_tenant_a/test-inference", headers=headers_a, json={})
    assert r_inf.status_code == 200
    inf_d = json.loads(r_inf.data)
    assert inf_d["mode"] == "live_hardware_telemetry"
    assert inf_d["latency_ms"] == 14.5
    assert "detected_class" not in inf_d
    assert inf_d["active_slot"] == "B"

    # 2. Billing checkout logs clean request when Stripe key is unconfigured
    r_bill = sec_client.post("/v1/billing/checkout", headers=headers_a, json={"plan": "team"})
    assert r_bill.status_code == 200
    assert json.loads(r_bill.data).get("status") == "request_logged"

    # 3. Public registration never escalates to admin even if matching ADMIN_EMAIL
    r_reg = sec_client.post(
        "/v1/auth/register",
        json={"name": "Fake Admin", "email": "admin_clone@mlopsde.me", "password": "SafePassword1!"},
    )
    assert r_reg.status_code == 200
    assert json.loads(r_reg.data)["user"]["is_admin"] is False


def test_request_id_console_alias_and_html_vs_json_404(sec_client):
    rh = sec_client.get("/v1/health")
    assert rh.status_code == 200
    rid = rh.headers.get("X-Request-Id", "")
    assert rid.startswith("req_")

    r_echo = sec_client.get("/v1/health", headers={"X-Request-Id": "trace_custom_42"})
    assert r_echo.headers.get("X-Request-Id") == "trace_custom_42"

    r_console = sec_client.get("/console")
    assert r_console.status_code == 200
    assert b"Fleet Dashboard" in r_console.data

    r_404_api = sec_client.get("/v1/does-not-exist")
    assert r_404_api.status_code == 404
    body_api = json.loads(r_404_api.data)
    assert body_api.get("code") == "NOT_FOUND"
    assert body_api.get("request_id")

    r_404_html = sec_client.get("/nonexistent-page-xyz", headers={"Accept": "text/html"})
    assert r_404_html.status_code == 404
    assert b"Route Not Registered" in r_404_html.data

    r_500_page = sec_client.get("/500")
    assert r_500_page.status_code == 200
    assert b"Unexpected server error" in r_500_page.data
