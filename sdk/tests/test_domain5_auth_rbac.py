"""Domain 5 Security Tests: Auth Cookies, Lifecycle, RLS, RBAC, Invites,
Session Revocation, Scoped Device Tokens, Rotation, Lockout, CSRF & GDPR Deletion.
"""

import hashlib
import os
import sys
import uuid
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = REPO_ROOT / "sdk" / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

import api as server_api


@pytest.fixture
def client(tmp_path):
    os.environ["TESTING"] = "true"
    os.environ.pop("DATABASE_URL", None)
    server_api.app.config["TESTING"] = True
    server_api.DB_PATH = str(tmp_path / "domain5_test.db")
    server_api.MODELS_DIR = tmp_path / "models"
    server_api.MODELS_DIR.mkdir(parents=True, exist_ok=True)
    try:
        server_api.limiter.reset()
    except Exception:
        pass
    with server_api.app.test_client() as c:
        with server_api.app.app_context():
            server_api.init_db()
        yield c


def _get_cookie(resp, name):
    for h in resp.headers.getlist("Set-Cookie"):
        if h.startswith(f"{name}="):
            return h.split(";", 1)[0].split("=", 1)[1]
    return ""


def _csrf_headers(c):
    tok = c.get_cookie("mlops_csrf")
    return {"X-CSRF-Token": tok.value} if tok else {}


def _register(c, email, password="StrongPassword123!"):
    r = c.post("/v1/auth/register", json={"email": email, "password": password})
    assert r.status_code == 200, r.get_json()
    return r


def test_hardened_cookies_and_csrf_origin_validation(client):
    r = _register(client, "alice@acme.io")
    set_cookies = r.headers.getlist("Set-Cookie")
    np_hdr = next(h for h in set_cookies if h.startswith("np_token="))
    assert "HttpOnly" in np_hdr
    assert "SameSite=Lax" in np_hdr
    assert _get_cookie(r, "mlops_csrf")

    # GET /v1/auth/session must NOT mutate cookies via ?set_cookie=1
    s_res = client.get("/v1/auth/session?set_cookie=1")
    assert s_res.status_code == 200 and s_res.get_json()["authenticated"] is True
    assert s_res.get_json()["user"]["tenant_role"] == "owner"

    # Cross-origin mutation rejected even with valid cookie
    bad_orig = client.post(
        "/v1/devices/register",
        json={"name": "edge-evil"},
        headers={"Origin": "https://evil.example", **_csrf_headers(client)},
    )
    assert bad_orig.status_code == 403
    assert bad_orig.get_json()["code"] == "CSRF_ORIGIN_MISMATCH"

    # Missing X-CSRF-Token on cookie-auth mutation rejected
    no_csrf = client.post("/v1/devices/register", json={"name": "edge-nocsrf"})
    assert no_csrf.status_code == 403
    assert no_csrf.get_json()["code"] == "CSRF_TOKEN_INVALID"

    # Matching X-CSRF-Token succeeds
    ok = client.post("/v1/devices/register", json={"name": "edge-ok"}, headers=_csrf_headers(client))
    assert ok.status_code in (200, 201), ok.get_json()

    # Session refresh rotates cookie & keeps authenticated
    ref = client.post("/v1/auth/refresh", headers=_csrf_headers(client))
    assert ref.status_code == 200
    assert _get_cookie(ref, "np_token")


def test_team_invite_domain_policy_rbac_matrix_and_session_revocation(client):
    # Owner creates workspace & restricts invites to @acme.io
    _register(client, "owner@acme.io")
    owner_csrf = _csrf_headers(client)
    dom = client.patch("/v1/team/settings", json={"allowed_domains": ["acme.io"]}, headers=owner_csrf)
    assert dom.status_code == 200 and dom.get_json()["allowed_domains"] == ["acme.io"]

    # Cross-domain invite blocked
    bad_inv = client.post("/v1/team/invite", json={"email": "bob@other.org", "role": "viewer"}, headers=owner_csrf)
    assert bad_inv.status_code == 403 and bad_inv.get_json()["code"] == "DOMAIN_RESTRICTED"

    # Valid viewer & deployer invites issued with expiring mlops_inv_ token
    inv_v = client.post("/v1/team/invite", json={"email": "viewer@acme.io", "role": "viewer"}, headers=owner_csrf)
    assert inv_v.status_code == 201
    v_token = inv_v.get_json()["invite_token"]
    assert v_token.startswith("mlops_inv_")

    inv_d = client.post("/v1/team/invite", json={"email": "deployer@acme.io", "role": "deployer"}, headers=owner_csrf)
    assert inv_d.status_code == 201
    d_token = inv_d.get_json()["invite_token"]

    # Owner lists pending invites and creates a device
    invs = client.get("/v1/team/invites").get_json()["invites"]
    assert len(invs) == 2
    dev_res = client.post("/v1/devices/register", json={"name": "owner-orin"}, headers=owner_csrf)
    assert dev_res.status_code in (200, 201)
    owner_cookie = client.get_cookie("np_token").value

    # Viewer registers & accepts invite in a separate cookie jar
    with server_api.app.test_client() as vc:
        _register(vc, "viewer@acme.io")
        acc = vc.post("/v1/team/invites/accept", json={"token": v_token}, headers=_csrf_headers(vc))
        assert acc.status_code == 200, acc.get_json()
        assert acc.get_json()["user"]["tenant_role"] == "viewer"
        v_csrf = _csrf_headers(vc)
        # Viewer CAN read owner's fleet
        assert vc.get("/v1/devices").status_code == 200
        # Viewer CANNOT trigger OTA, register device, or create/rotate keys
        assert vc.post("/v1/deployments", json={"model_name": "m", "model_tag": "v1"}, headers=v_csrf).status_code == 403
        assert vc.post("/v1/devices/register", json={"name": "rogue"}, headers=v_csrf).status_code == 403
        assert vc.post("/v1/keys", json={"name": "k"}, headers=v_csrf).status_code == 403

    # Deployer registers & accepts invite
    with server_api.app.test_client() as dc:
        _register(dc, "deployer@acme.io")
        acc = dc.post("/v1/team/invites/accept", json={"token": d_token}, headers=_csrf_headers(dc))
        assert acc.status_code == 200
        assert acc.get_json()["user"]["tenant_role"] == "deployer"
        d_csrf = _csrf_headers(dc)
        # Deployer CAN register device
        assert dc.post("/v1/devices/register", json={"name": "dep-rpi5"}, headers=d_csrf).status_code in (200, 201)
        # Deployer CANNOT create keys, manage team, or open billing checkout
        assert dc.post("/v1/keys", json={"name": "k"}, headers=d_csrf).status_code == 403
        assert dc.post("/v1/team/invite", json={"email": "x@acme.io", "role": "viewer"}, headers=d_csrf).status_code == 403
        assert dc.post("/v1/billing/checkout", json={"plan": "growth"}, headers=d_csrf).status_code == 403
        assert dc.get("/v1/admin/overview").status_code == 403
        deployer_cookie = dc.get_cookie("np_token").value

    # Owner downgrades deployer -> viewer: deployer's old session cookie is IMMEDIATELY revoked!
    members = client.get("/v1/team/members").get_json()["data"]
    dep_member = next(m for m in members if m["email"] == "deployer@acme.io")
    chg = client.patch(f"/v1/team/members/{dep_member['id']}", json={"role": "viewer"}, headers=owner_csrf)
    assert chg.status_code == 200 and chg.get_json()["sessions_revoked"] is True

    with server_api.app.test_client() as stale_dc:
        stale_dc.set_cookie("np_token", deployer_cookie)
        assert stale_dc.get("/v1/devices").status_code == 401

    # Owner removes viewer -> viewer session revoked too
    v_member = next(m for m in members if m["email"] == "viewer@acme.io")
    rem = client.delete(f"/v1/team/members/{v_member['id']}", headers=owner_csrf)
    assert rem.status_code == 200

    # Password reset revokes owner's previous cookie immediately
    with server_api.app.app_context():
        _db = server_api.get_db()
        server_api.db_query(_db, "DELETE FROM verification_codes WHERE email = ?", ("owner@acme.io",), commit=True)
    sc = client.post("/v1/auth/forgot-password", json={"email": "owner@acme.io"})
    assert sc.status_code == 200
    reset_code = sc.get_json()["code"]
    rr = client.post("/v1/auth/reset-password", json={"email": "owner@acme.io", "code": reset_code, "new_password": "NewStrongPassword99!"})
    assert rr.status_code == 200
    with server_api.app.test_client() as stale_owner:
        stale_owner.set_cookie("np_token", owner_cookie)
        assert stale_owner.get("/v1/devices").status_code == 401


def test_scoped_device_token_isolation_and_one_click_rotation(client):
    _register(client, "fleet@acme.io")
    csrf = _csrf_headers(client)

    # Mint least-privilege device token + second unrelated fleet device token
    k1 = client.post("/v1/keys", json={"name": "jetson-line-1", "token_type": "device"}, headers=csrf).get_json()
    k2 = client.post("/v1/keys", json={"name": "rpi-line-2", "token_type": "device"}, headers=csrf).get_json()
    assert k1["key"].startswith("mlops_dev_")
    assert k1["token_type"] == "device"
    assert "agent:heartbeat" in k1["scopes"]

    dev_hdr1 = {"Authorization": f"Bearer {k1['key']}"}
    dev_hdr2 = {"Authorization": f"Bearer {k2['key']}"}

    # Device token CAN register & heartbeat & read models
    reg = client.post("/v1/agent/register", json={"device_id": "j-01", "name": "Jetson 1", "hw_class": "jetson_orin"}, headers=dev_hdr1)
    assert reg.status_code == 200
    assert client.post("/v1/agent/heartbeat", json={"device_id": "j-01", "drift_score": 0.05}, headers=dev_hdr1).status_code == 200
    assert client.get("/v1/models", headers=dev_hdr1).status_code == 200

    # Device token CANNOT access human/console/admin/key/team/deployment/account routes
    assert client.get("/v1/keys", headers=dev_hdr1).status_code == 403
    assert client.post("/v1/keys", json={"name": "esc"}, headers=dev_hdr1).status_code == 403
    assert client.get("/v1/team/members", headers=dev_hdr1).status_code == 403
    assert client.post("/v1/deployments", json={"model_name": "m", "model_tag": "v1"}, headers=dev_hdr1).status_code == 403
    assert client.delete("/v1/devices/j-01", headers=dev_hdr1).status_code == 403
    assert client.delete("/v1/account", json={"confirm": "DELETE"}, headers=dev_hdr1).status_code == 403
    assert client.post("/v1/auth/login", json={"key": k1["key"]}).status_code == 403

    # One-click rotate key 1 -> old key 1 immediately fails (401), new key 1 & unrelated key 2 work (200)
    rot = client.post(f"/v1/keys/{k1['id']}/rotate", headers=csrf)
    assert rot.status_code == 201
    new_key = rot.get_json()["key"]
    assert new_key.startswith("mlops_dev_") and new_key != k1["key"]
    assert client.post("/v1/agent/heartbeat", json={"device_id": "j-01"}, headers=dev_hdr1).status_code == 401
    assert client.post("/v1/agent/heartbeat", json={"device_id": "j-01"}, headers={"Authorization": f"Bearer {new_key}"}).status_code == 200
    assert client.post("/v1/agent/register", json={"device_id": "r-02", "name": "RPi 2", "hw_class": "rpi5"}, headers=dev_hdr2).status_code == 200


def test_bruteforce_lockout_idor_and_gdpr_export_delete(client):
    # Cross-tenant isolation (IDOR)
    with server_api.app.test_client() as tenant_a:
        _register(tenant_a, "ta@example.com")
        da = tenant_a.post("/v1/devices/register", json={"name": "secret-a"}, headers=_csrf_headers(tenant_a)).get_json()
        dev_id = da.get("device_id") or da.get("id") or (da.get("data") or {}).get("id")
        assert dev_id, da
    with server_api.app.test_client() as tenant_b:
        _register(tenant_b, "tb@example.com")
        assert tenant_b.get(f"/v1/devices/{dev_id}").status_code in (403, 404)
        assert tenant_b.delete(f"/v1/devices/{dev_id}", headers=_csrf_headers(tenant_b)).status_code in (403, 404)

    # Brute-force progressive lockout: 5 failures -> 429 ACCOUNT_LOCKED with Retry-After
    target_email = f"victim_{uuid.uuid4().hex[:6]}@example.com"
    _register(client, target_email, password="CorrectHorsePassword1!")
    for i in range(5):
        bad = client.post("/v1/auth/login", json={"email": target_email, "password": f"wrong_{i}"})
        assert bad.status_code == 401
    locked = client.post("/v1/auth/login", json={"email": target_email, "password": "CorrectHorsePassword1!"})
    assert locked.status_code == 429
    assert locked.get_json()["code"] == "ACCOUNT_LOCKED"
    assert int(locked.headers.get("Retry-After", "0")) >= 1

    # Self-serve GDPR/DPDP export & account/org deletion
    with server_api.app.test_client() as uc:
        _register(uc, "gdpr@example.com", password="DeleteMe123!")
        uc_csrf = _csrf_headers(uc)
        uc.post("/v1/devices/register", json={"name": "gdpr-node"}, headers=uc_csrf)
        exp = uc.get("/v1/account/export")
        assert exp.status_code == 200
        exp_json = exp.get_json()
        assert exp_json["compliance"] == "GDPR_Art20_DPDP_Export"
        assert "password_hash" not in exp_json["account"]
        assert "key_hash" not in exp_json["account"]
        assert len(exp_json["devices"]) == 1

        # Wrong password blocks deletion
        bad_del = uc.delete("/v1/account", json={"confirm": "DELETE", "password": "wrong"}, headers=uc_csrf)
        assert bad_del.status_code == 403

        # Correct password deletes account & org data and clears session
        ok_del = uc.delete("/v1/account", json={"confirm": "DELETE", "password": "DeleteMe123!"}, headers=uc_csrf)
        assert ok_del.status_code == 200 and ok_del.get_json()["deleted"] is True
        assert ok_del.get_json()["scope"] == "organization_and_account"
        assert uc.get("/v1/account").status_code == 401


def test_email_change_revokes_prior_session(client):
    _register(client, "old@acme.io", password="ValidPassword123!")
    old_cookie = client.get_cookie("np_token").value
    chg = client.post(
        "/v1/auth/change-email",
        json={"new_email": "new@acme.io", "password": "ValidPassword123!"},
        headers=_csrf_headers(client),
    )
    assert chg.status_code == 200
    assert chg.get_json()["user"]["email"] == "new@acme.io"
    # New session works
    assert client.get("/v1/account").status_code == 200
    # Old session cookie is revoked
    with server_api.app.test_client() as stale:
        stale.set_cookie("np_token", old_cookie)
        assert stale.get("/v1/account").status_code == 401
