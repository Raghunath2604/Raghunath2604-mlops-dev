"""Expert security & E2E tests for Auth, Email OTP, Purpose Scoping,
Pre-Account Takeover Defense, RFC 6238 TOTP 2FA, Recovery Codes & Privacy.
"""

import hashlib
import os
import sys
import time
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
    server_api.DB_PATH = str(tmp_path / "auth_sec_test.db")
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


def _csrf(c):
    tok = c.get_cookie("mlops_csrf")
    return {"X-CSRF-Token": tok.value} if tok else {}


def _current_totp(secret_b32, offset_steps=0):
    step = int(time.time() // 30) + offset_steps
    return server_api._totp_code_at(secret_b32, step)


def test_password_strength_spaces_consent_and_no_store_headers(client):
    # Weak passwords rejected
    for bad_pw in ("short", "12345678", "password123", "aaaaaaaa", "alice1234"):
        r = client.post("/v1/auth/register", json={"email": "alice@example.com", "password": bad_pw})
        assert r.status_code == 400 and r.get_json()["code"] == "WEAK_PASSWORD", (bad_pw, r.get_json())

    # Explicit declined consent rejected
    r_no_consent = client.post(
        "/v1/auth/register",
        json={"email": "alice@example.com", "password": "  Valid Space Pw! 99  ", "accept_terms": False},
    )
    assert r_no_consent.status_code == 400 and r_no_consent.get_json()["code"] == "CONSENT_REQUIRED"

    # Valid registration preserves display_name, spaces in password, and returns no-store headers
    r = client.post(
        "/v1/auth/register",
        json={"name": "Alice Engineer", "email": "alice@example.com", "password": "  Valid Space Pw! 99  ", "accept_terms": True},
    )
    assert r.status_code == 200, r.get_json()
    assert "no-store" in (r.headers.get("Cache-Control") or "")
    u = r.get_json()["user"]
    assert u["display_name"] == "Alice Engineer"
    assert u["email_verified"] is False
    assert u["mfa_enabled"] is False
    assert u["privacy_consent_at"]

    # Login fails if spaces are stripped, succeeds with exact spaces
    assert client.post("/v1/auth/login", json={"email": "alice@example.com", "password": "Valid Space Pw! 99"}).status_code == 401
    ok_login = client.post("/v1/auth/login", json={"email": "alice@example.com", "password": "  Valid Space Pw! 99  "})
    assert ok_login.status_code == 200


def test_otp_purpose_isolation_cooldown_paste_and_attempt_cap(client):
    # Signup automatically triggers a verify_email OTP — immediate resend hits 60s cooldown
    reg = client.post("/v1/auth/register", json={"name": "Bob", "email": "bob@acme.io", "password": "StrongPassword!42"})
    assert reg.status_code == 200
    csrf = _csrf(client)
    cool = client.post("/v1/auth/verify-email/send", headers=csrf)
    assert cool.status_code == 429 and cool.get_json()["code"] == "OTP_COOLDOWN"
    assert int(cool.headers.get("Retry-After", "0")) >= 1

    # Fresh email for forgot-password: password_reset OTP MUST NOT work at /v1/auth/verify-code
    reg2 = client.post("/v1/auth/register", json={"name": "ResetBob", "email": "resetbob@acme.io", "password": "StrongPassword!42"})
    assert reg2.status_code == 200
    with server_api.app.app_context():
        db = server_api.get_db()
        server_api.db_query(db, "DELETE FROM verification_codes WHERE email = ?", ("resetbob@acme.io",), commit=True)
    fp = client.post("/v1/auth/forgot-password", json={"email": "resetbob@acme.io"})
    assert fp.status_code == 200
    reset_code = fp.get_json()["code"]
    cross_login = client.post("/v1/auth/verify-code", json={"email": "resetbob@acme.io", "code": reset_code})
    assert cross_login.status_code == 400
    assert cross_login.get_json()["code"] == "OTP_PURPOSE_MISMATCH"

    # Dedicated passwordless login email: test whitespace normalization & 5-attempt lockout
    sc = client.post("/v1/auth/send-code", json={"email": "otpuser@acme.io", "purpose": "login"})
    assert sc.status_code == 200
    otp = sc.get_json()["code"]
    spaced = f"{otp[:3]} {otp[3:]}"
    with server_api.app.test_client() as oc:
        ok = oc.post("/v1/auth/verify-code", json={"email": "otpuser@acme.io", "code": spaced})
        assert ok.status_code == 200 and ok.get_json()["user"]["email_verified"] is True

    # Brute-forcing 5 wrong codes deletes OTP and returns 429
    client.post("/v1/auth/send-code", json={"email": "bruted@acme.io", "purpose": "login"})
    for i in range(4):
        bad = client.post("/v1/auth/verify-code", json={"email": "bruted@acme.io", "code": f"00000{i}"})
        assert bad.status_code in (400, 429)
    final_bad = client.post("/v1/auth/verify-code", json={"email": "bruted@acme.io", "code": "999999"})
    assert final_bad.status_code == 429


def test_pre_account_takeover_neutralized_on_otp_and_oauth_link(client):
    # Scenario A: attacker pre-registers victim1@acme.io (unverified)
    att = client.post("/v1/auth/register", json={"email": "victim1@acme.io", "password": "AttackerPassword1!"})
    assert att.status_code == 200
    att_cookie = client.get_cookie("np_token").value

    # Real owner signs in via passwordless email OTP -> wait past cooldown via DB update
    with server_api.app.app_context():
        db = server_api.get_db()
        server_api.db_query(db, "DELETE FROM verification_codes WHERE email = ?", ("victim1@acme.io",), commit=True)

    with server_api.app.test_client() as vc:
        sc = vc.post("/v1/auth/send-code", json={"email": "victim1@acme.io", "purpose": "login"})
        assert sc.status_code == 200
        ok = vc.post("/v1/auth/verify-code", json={"email": "victim1@acme.io", "code": sc.get_json()["code"]})
        assert ok.status_code == 200

    # Attacker's pre-set password and session cookie MUST now fail!
    assert client.post("/v1/auth/login", json={"email": "victim1@acme.io", "password": "AttackerPassword1!"}).status_code == 401
    with server_api.app.test_client() as stale:
        stale.set_cookie("np_token", att_cookie)
        assert stale.get("/v1/account").status_code == 401

    # Scenario B: attacker pre-registers victim2@acme.io (unverified), then victim signs in with verified OAuth
    with server_api.app.test_client() as ac2:
        assert ac2.post("/v1/auth/register", json={"email": "victim2@acme.io", "password": "AttackerPassword2!"}).status_code == 200
        att_cookie2 = ac2.get_cookie("np_token").value
    with server_api.app.test_client() as oc2:
        r_oa = oc2.post("/v1/auth/oauth/google", json={"email": "victim2@acme.io", "name": "Real Victim", "google_id": "g_victim_2"})
        assert r_oa.status_code == 200
    assert client.post("/v1/auth/login", json={"email": "victim2@acme.io", "password": "AttackerPassword2!"}).status_code == 401
    with server_api.app.test_client() as stale2:
        stale2.set_cookie("np_token", att_cookie2)
        assert stale2.get("/v1/account").status_code == 401


def test_full_totp_2fa_recovery_codes_replay_guard_and_privacy_export(client):
    reg = client.post("/v1/auth/register", json={"name": "Secure Ops", "email": "ops2fa@acme.io", "password": "UltraStrongPassword!99"})
    assert reg.status_code == 200
    csrf = _csrf(client)

    # Setup 2FA -> secret encrypted at rest (MLOPSTOTP1:)
    setup = client.post("/v1/auth/2fa/setup", headers=csrf)
    assert setup.status_code == 200
    secret_b32 = setup.get_json()["secret"]
    assert setup.get_json()["otpauth_uri"].startswith("otpauth://totp/")
    with server_api.app.app_context():
        db = server_api.get_db()
        raw_row = server_api.db_query(db, "SELECT totp_secret_enc FROM api_keys WHERE LOWER(name) = ?", ("ops2fa@acme.io",), fetchone=True)
        assert str(raw_row["totp_secret_enc"]).startswith("MLOPSTOTP1:")
        assert secret_b32 not in str(raw_row["totp_secret_enc"])

    # Invalid code rejected; valid TOTP enables 2FA and returns 8 single-use recovery codes
    assert client.post("/v1/auth/2fa/enable", json={"code": "000000"}, headers=csrf).status_code == 400
    code_now = _current_totp(secret_b32)
    en = client.post("/v1/auth/2fa/enable", json={"code": code_now}, headers=csrf)
    assert en.status_code == 200 and en.get_json()["mfa_enabled"] is True
    recovery_codes = en.get_json()["recovery_codes"]
    assert len(recovery_codes) == 8

    # Password login returns mfa_required challenge (NO np_token session minted!)
    with server_api.app.test_client() as c2:
        l1 = c2.post("/v1/auth/login", json={"email": "ops2fa@acme.io", "password": "UltraStrongPassword!99"})
        assert l1.status_code == 200
        l1j = l1.get_json()
        assert l1j["mfa_required"] is True
        chal = l1j["mfa_challenge_token"]
        assert c2.get_cookie("np_token") is None

        # Challenge token MUST NOT work as session cookie
        c2.set_cookie("np_token", chal)
        assert c2.get("/v1/account").status_code == 401
        c2.delete_cookie("np_token")

        # Replaying the exact same time-step TOTP code just used in enable MUST fail
        assert c2.post("/v1/auth/2fa/verify", json={"mfa_challenge_token": chal, "code": code_now}).status_code == 401

        # Next valid recovery code succeeds once and is burned immediately
        rc0 = recovery_codes[0]
        v_ok = c2.post("/v1/auth/2fa/verify", json={"mfa_challenge_token": chal, "recovery_code": rc0})
        assert v_ok.status_code == 200
        assert v_ok.get_json()["used_recovery_code"] is True
        assert v_ok.get_json()["recovery_codes_remaining"] == 7
        assert c2.get("/v1/account").status_code == 200

    # Reusing burned recovery code fails
    with server_api.app.test_client() as c3:
        l2 = c3.post("/v1/auth/login", json={"email": "ops2fa@acme.io", "password": "UltraStrongPassword!99"})
        chal2 = l2.get_json()["mfa_challenge_token"]
        assert c3.post("/v1/auth/2fa/verify", json={"mfa_challenge_token": chal2, "recovery_code": rc0}).status_code == 401
        # Fresh recovery code works for login
        assert c3.post("/v1/auth/2fa/verify", json={"mfa_challenge_token": chal2, "recovery_code": recovery_codes[1]}).status_code == 200

    # Privacy toggle & GDPR export never leaks secrets/hashes
    priv = client.patch("/v1/account/privacy", json={"telemetry_opt_out": True}, headers=csrf)
    assert priv.status_code == 200 and priv.get_json()["telemetry_opt_out"] is True
    exp = client.get("/v1/account/export").get_json()
    assert exp["account"]["display_name"] == "Secure Ops"
    assert exp["account"]["mfa_enabled"] is True
    assert exp["account"]["telemetry_opt_out"] is True
    for forbidden in ("password_hash", "key_hash", "totp_secret_enc", "totp_backup_codes"):
        assert forbidden not in exp["account"]

    # Deleting a 2FA-protected account without MFA code MUST fail
    assert client.delete("/v1/account", json={"confirm": "DELETE", "password": "UltraStrongPassword!99"}, headers=csrf).status_code == 403

    # Disabling 2FA requires BOTH password AND valid recovery/TOTP code
    assert client.post("/v1/auth/2fa/disable", json={"password": "UltraStrongPassword!99", "code": "000000"}, headers=csrf).status_code == 403
    dis = client.post("/v1/auth/2fa/disable", json={"password": "UltraStrongPassword!99", "recovery_code": recovery_codes[2]}, headers=csrf)
    assert dis.status_code == 200 and dis.get_json()["user"]["mfa_enabled"] is False


def test_verified_change_email_password_change_and_oauth_bypass_blocked(client):
    client.post("/v1/auth/register", json={"email": "owner1@acme.io", "password": "FirstPassword!123"})
    csrf = _csrf(client)
    old_cookie = client.get_cookie("np_token").value

    # Password change rejects wrong current pw and reuse, then succeeds & revokes old cookie
    assert client.post("/v1/auth/change-password", json={"current_password": "wrong", "new_password": "SecondPassword!123"}, headers=csrf).status_code == 403
    assert client.post("/v1/auth/change-password", json={"current_password": "FirstPassword!123", "new_password": "FirstPassword!123"}, headers=csrf).status_code == 400
    cp = client.post("/v1/auth/change-password", json={"current_password": "FirstPassword!123", "new_password": "SecondPassword!123"}, headers=csrf)
    assert cp.status_code == 200 and cp.get_json()["user"]["password_changed_at"]
    csrf = _csrf(client)
    with server_api.app.test_client() as stale:
        stale.set_cookie("np_token", old_cookie)
        assert stale.get("/v1/account").status_code == 401

    # 2-step verified email change
    req = client.post("/v1/auth/change-email/request", json={"new_email": "verified2@acme.io", "password": "SecondPassword!123"}, headers=csrf)
    assert req.status_code == 200
    chg_code = req.get_json()["code"]
    conf = client.post("/v1/auth/change-email/confirm", json={"new_email": "verified2@acme.io", "code": chg_code}, headers=csrf)
    assert conf.status_code == 200
    assert conf.get_json()["user"]["email"] == "verified2@acme.io"
    assert conf.get_json()["user"]["email_verified"] is True

    # OAuth-only account CANNOT bypass /v1/auth/change-email without password or step-up OTP!
    with server_api.app.test_client() as oac:
        assert oac.post("/v1/auth/oauth/github", json={"username": "ghdev", "email": "ghdev@acme.io", "github_id": "9911"}).status_code == 200
        bypass = oac.post("/v1/auth/change-email", json={"new_email": "hijack@evil.test"}, headers=_csrf(oac))
        assert bypass.status_code == 403 and bypass.get_json()["code"] == "STEP_UP_REQUIRED"


def test_sdk_frontend_api_8_of_8_parity():
    pairs = [
        ("api.py", "index.py"),
        ("billing.py", "billing.py"),
        ("copilot.py", "copilot.py"),
        ("email_service.py", "email_service.py"),
        ("model_safety.py", "model_safety.py"),
        ("ota_crypto.py", "ota_crypto.py"),
        ("resilience.py", "resilience.py"),
        ("validators.py", "validators.py"),
    ]
    for s_name, f_name in pairs:
        s_h = hashlib.sha256((REPO_ROOT / "sdk" / "server" / s_name).read_bytes()).hexdigest()
        f_h = hashlib.sha256((REPO_ROOT / "frontend" / "api" / f_name).read_bytes()).hexdigest()
        assert s_h == f_h, f"Parity mismatch: {s_name} vs {f_name}"


def test_otp_email_omits_code_from_subject_and_redacts_failure_logs(monkeypatch, capsys):
    import email_service as es

    captured = {}
    monkeypatch.setenv("RESEND_API_KEY", "re_test_placeholder")
    monkeypatch.setenv("SMTP_FROM_EMAIL", "mlopsde.me <hello@mlopsde.me>")

    def _fake_send(params):
        captured["params"] = dict(params)
        return {"id": "email_test"}

    monkeypatch.setattr(es, "_send_resend_with_breaker", _fake_send)
    ok = es.send_otp_email("dev@mlopsde.me", "482917", purpose="login")
    assert ok is True
    assert "482917" not in captured["params"]["subject"]
    assert "482917" in captured["params"]["html"]
    assert "482917" in captured["params"]["text"]

    def _fail_send(_params):
        raise RuntimeError("Upstream rejected payload containing 482917")

    monkeypatch.setattr(es, "_send_resend_with_breaker", _fail_send)
    assert es.send_otp_email("dev@mlopsde.me", "482917", purpose="login") is False
    out = capsys.readouterr().out
    assert "482917" not in out
    assert "[REDACTED]" in out

