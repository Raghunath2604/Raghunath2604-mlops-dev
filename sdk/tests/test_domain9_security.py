"""Domain 9: Application & Infrastructure Security verification suite (items 97-108)."""

import base64
import hashlib
import hmac
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = REPO_ROOT / "sdk" / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

os.environ.setdefault("TESTING", "true")
_TMP_DB = Path(tempfile.gettempdir()) / "mlops_domain9_test.db"
os.environ["MLOPS_DB"] = str(_TMP_DB)

import api as api_mod  # noqa: E402
import billing as billing_mod  # noqa: E402
import ota_crypto  # noqa: E402
import resilience  # noqa: E402


@pytest.fixture
def client():
    api_mod.app.config["TESTING"] = True
    try:
        api_mod.limiter.reset()
    except Exception:
        pass
    with api_mod.app.test_client() as c:
        yield c


# ── Item 97: KMS / HSM Signing Provider Abstraction ──────────────────────────
def test_require_kms_blocks_raw_env_key(monkeypatch):
    monkeypatch.setenv("MLOPS_REQUIRE_KMS", "true")
    monkeypatch.setenv("MLOPS_SIGNING_PROVIDER", "env")
    with pytest.raises(RuntimeError, match="MLOPS_REQUIRE_KMS=true"):
        ota_crypto.load_or_create_signing_key()


def test_unknown_signing_provider_rejected(monkeypatch):
    monkeypatch.setenv("MLOPS_SIGNING_PROVIDER", "plaintext_file")
    with pytest.raises(ValueError, match="Unsupported MLOPS_SIGNING_PROVIDER"):
        ota_crypto.get_signing_provider()


def test_vault_transit_signing_and_pubkey(monkeypatch):
    priv = ed25519.Ed25519PrivateKey.generate()
    pub_raw = priv.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    pub_b64 = base64.b64encode(pub_raw).decode("ascii")

    monkeypatch.setenv("MLOPS_SIGNING_PROVIDER", "vault")
    monkeypatch.setenv("MLOPS_REQUIRE_KMS", "true")
    monkeypatch.setenv("VAULT_ADDR", "https://vault.internal:8200")
    monkeypatch.setenv("VAULT_TOKEN", "s.unit_test_vault_token")

    def fake_http_json(url, *, method="GET", headers=None, body=None, timeout=5.0):
        assert headers["X-Vault-Token"] == "s.unit_test_vault_token"
        if method == "POST" and "/transit/sign/" in url:
            msg = base64.b64decode(body["input"])
            sig = base64.b64encode(priv.sign(msg)).decode("ascii")
            return {"data": {"signature": f"vault:v1:{sig}"}}
        if method == "GET" and "/transit/keys/" in url:
            return {"data": {"latest_version": "1", "keys": {"1": {"public_key": pub_b64}}}}
        raise AssertionError(f"Unexpected Vault call: {method} {url}")

    with patch.object(ota_crypto, "_http_json", side_effect=fake_http_json):
        sha = "a" * 64
        sig_b64, got_pub = ota_crypto.sign_artifact("defect-net", "v2.0", "orin", sha, 4096)
        assert got_pub == pub_b64
        assert ota_crypto.verify_artifact_signature(got_pub, "defect-net", "v2.0", "orin", sha, 4096, sig_b64)
        info = ota_crypto.get_signing_key_info()
        assert info["provider"] == "vault"
        assert info["kms_backed"] is True
        assert info["key_id"] == "mlops-ctrl-v1"


def test_gcp_kms_signing_and_pem_pubkey(monkeypatch):
    priv = ed25519.Ed25519PrivateKey.generate()
    pub_pem = priv.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode("utf-8")

    monkeypatch.setenv("MLOPS_SIGNING_PROVIDER", "gcp_kms")
    monkeypatch.setenv("GCP_KMS_KEY_VERSION", "projects/p/locations/global/keyRings/r/cryptoKeys/k/cryptoKeyVersions/1")
    monkeypatch.setenv("GCP_KMS_ACCESS_TOKEN", "ya29.unit_test_token")

    def fake_http_json(url, *, method="GET", headers=None, body=None, timeout=5.0):
        assert headers["Authorization"] == "Bearer ya29.unit_test_token"
        if url.endswith(":asymmetricSign"):
            msg = base64.b64decode(body["data"])
            return {"signature": base64.b64encode(priv.sign(msg)).decode("ascii")}
        if url.endswith("/publicKey"):
            return {"pem": pub_pem}
        raise AssertionError(f"Unexpected GCP KMS call: {method} {url}")

    with patch.object(ota_crypto, "_http_json", side_effect=fake_http_json):
        sha = "b" * 64
        sig_b64, got_pub = ota_crypto.sign_artifact("vision", "v1.1", "hailo", sha, 2048)
        assert ota_crypto.verify_artifact_signature(got_pub, "vision", "v1.1", "hailo", sha, 2048, sig_b64)


def test_public_key_endpoint_reports_provider_metadata(client, monkeypatch):
    monkeypatch.setenv("MLOPS_SIGNING_PROVIDER", "env")
    monkeypatch.delenv("MLOPS_REQUIRE_KMS", raising=False)
    r = client.get("/v1/keys/public")
    assert r.status_code == 200
    body = r.get_json()
    assert body["algorithm"] == "Ed25519"
    assert body["key_id"] == "mlops-ctrl-v1"
    assert body["provider"] == "env"
    assert body["kms_backed"] is False
    assert body["public_key_ed25519"]


# ── Item 99: Strict Security Response Headers ────────────────────────────────
def test_api_security_headers(client):
    r = client.get("/v1/health", headers={"X-Forwarded-Proto": "https"})
    assert r.status_code == 200
    assert r.headers["X-Frame-Options"] == "DENY"
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert "strict-origin-when-cross-origin" in r.headers["Referrer-Policy"]
    assert "max-age=63072000" in r.headers["Strict-Transport-Security"]
    assert "preload" in r.headers["Strict-Transport-Security"]
    csp = r.headers["Content-Security-Policy"]
    assert "frame-ancestors 'none'" in csp
    assert "object-src 'none'" in csp


def test_vercel_security_headers_config():
    cfg = json.loads((REPO_ROOT / "frontend" / "vercel.json").read_text(encoding="utf-8"))
    global_rule = next(h for h in cfg["headers"] if h["source"] == "/(.*)")
    hdrs = {item["key"]: item["value"] for item in global_rule["headers"]}
    assert hdrs["X-Frame-Options"] == "DENY"
    assert hdrs["X-Content-Type-Options"] == "nosniff"
    assert hdrs["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert "max-age=63072000" in hdrs["Strict-Transport-Security"]
    assert "frame-ancestors 'none'" in hdrs["Content-Security-Policy"]


# ── Item 100: Strict Production CORS Allowlist ───────────────────────────────
def test_cors_allowlist_strict_in_production(monkeypatch):
    monkeypatch.delenv("TESTING", raising=False)
    monkeypatch.setenv("FLASK_ENV", "production")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://staging.mlopsde.me, https://qa.mlopsde.me/")
    origins = api_mod._build_allowed_cors_origins()
    assert origins == ["https://mlopsde.me", "https://staging.mlopsde.me", "https://qa.mlopsde.me"]
    assert "http://localhost:8000" not in origins
    assert "http://127.0.0.1:8000" not in origins

    with api_mod.app.test_request_context("/v1/health", headers={"Host": "mlopsde.me", "X-Forwarded-Proto": "https"}):
        assert api_mod._is_trusted_origin("https://mlopsde.me") is True
        assert api_mod._is_trusted_origin("https://staging.mlopsde.me") is True
        assert api_mod._is_trusted_origin("http://localhost:8000") is False
        assert api_mod._is_trusted_origin("https://evil.example") is False


# ── Item 101: Turnstile Fail-Closed Enforcement ──────────────────────────────
def test_turnstile_fails_closed_when_secret_configured(client, monkeypatch):
    monkeypatch.setenv("TURNSTILE_SECRET", "unit_test_turnstile_secret")
    monkeypatch.setenv("TURNSTILE_HOSTNAMES", "mlopsde.me")
    monkeypatch.setenv("TURNSTILE_ENFORCE", "true")
    monkeypatch.setenv("TURNSTILE_ENFORCE_IN_TESTS", "1")

    # Missing token must fail closed on login, register, waitlist, and public copilot
    r_login = client.post("/v1/auth/login", json={"email": "ops@acme.io", "password": "Password123!"})
    assert r_login.status_code == 400
    assert r_login.get_json()["code"] == "TURNSTILE_REQUIRED"

    r_reg = client.post("/v1/auth/register", json={"email": "new@acme.io", "password": "Password123!"})
    assert r_reg.status_code == 400
    assert r_reg.get_json()["code"] == "TURNSTILE_REQUIRED"

    r_wait = client.post("/api/waitlist", json={"email": "lead@acme.io", "name": "Lead"})
    assert r_wait.status_code == 400
    assert r_wait.get_json()["code"] == "TURNSTILE_REQUIRED"

    r_cop = client.post("/v1/public/copilot", json={"question": "Show drifting nodes"})
    assert r_cop.status_code == 400
    assert r_cop.get_json()["code"] == "TURNSTILE_REQUIRED"

    # Valid Turnstile response passes action + hostname verification
    fake_resp = MagicMock()
    fake_resp.ok = True
    fake_resp.json.return_value = {"success": True, "action": "demo_copilot", "hostname": "mlopsde.me"}
    with patch.object(api_mod.requests, "post", return_value=fake_resp):
        r_ok = client.post(
            "/v1/public/copilot",
            json={"question": "Show drifting nodes", "turnstile_response": "valid-tok"},
        )
        assert r_ok.status_code == 200

    # Wrong hostname is rejected
    fake_resp.json.return_value = {"success": True, "action": "demo_copilot", "hostname": "evil.example"}
    with patch.object(api_mod.requests, "post", return_value=fake_resp):
        r_bad = client.post(
            "/v1/public/copilot",
            json={"question": "Show drifting nodes", "turnstile_response": "wrong-host-tok"},
        )
        assert r_bad.status_code == 400


# ── Item 105: Signed Incoming Webhooks (Razorpay + GitHub HMAC-SHA256) ───────
def test_razorpay_and_github_webhook_hmac_verification(client, monkeypatch):
    rzp_secret = "rzp_whsec_unit_test_123"
    gh_secret = "gh_whsec_unit_test_456"
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", rzp_secret)
    monkeypatch.setenv("GITHUB_WEBHOOK_SECRET", gh_secret)

    rzp_body = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": {"notes": {}}}}}).encode("utf-8")
    rzp_sig = hmac.new(rzp_secret.encode("utf-8"), rzp_body, hashlib.sha256).hexdigest()

    assert billing_mod.verify_razorpay_signature(rzp_body, rzp_sig, rzp_secret) is True
    assert billing_mod.verify_razorpay_signature(rzp_body, "0" * 64, rzp_secret) is False

    r_forged = client.post(
        "/v1/billing/razorpay/webhook",
        data=rzp_body,
        content_type="application/json",
        headers={"X-Razorpay-Signature": "deadbeef"},
    )
    assert r_forged.status_code == 401

    rzp_evt_id = f"evt_rzp_{os.urandom(4).hex()}"
    gh_deliv_id = f"deliv_{os.urandom(4).hex()}"

    r_valid = client.post(
        "/v1/billing/razorpay/webhook",
        data=rzp_body,
        content_type="application/json",
        headers={"X-Razorpay-Signature": rzp_sig, "X-Razorpay-Event-Id": rzp_evt_id},
    )
    assert r_valid.status_code == 200
    assert r_valid.get_json()["status"] == "success"

    r_dup = client.post(
        "/v1/billing/razorpay/webhook",
        data=rzp_body,
        content_type="application/json",
        headers={"X-Razorpay-Signature": rzp_sig, "X-Razorpay-Event-Id": rzp_evt_id},
    )
    assert r_dup.status_code == 200
    assert r_dup.get_json()["status"] == "duplicate_ignored"

    gh_body = json.dumps({"action": "completed"}).encode("utf-8")
    gh_sig = "sha256=" + hmac.new(gh_secret.encode("utf-8"), gh_body, hashlib.sha256).hexdigest()
    assert billing_mod.verify_github_signature(gh_body, gh_sig, gh_secret) is True
    assert billing_mod.verify_github_signature(gh_body, "sha1=bad", gh_secret) is False

    g_forged = client.post(
        "/v1/webhooks/github",
        data=gh_body,
        content_type="application/json",
        headers={"X-Hub-Signature-256": "sha256=" + "f" * 64, "X-GitHub-Event": "workflow_run"},
    )
    assert g_forged.status_code == 401

    g_ok = client.post(
        "/v1/webhooks/github",
        data=gh_body,
        content_type="application/json",
        headers={"X-Hub-Signature-256": gh_sig, "X-GitHub-Event": "workflow_run", "X-GitHub-Delivery": gh_deliv_id},
    )
    assert g_ok.status_code == 200
    assert g_ok.get_json()["status"] == "accepted"

    g_dup = client.post(
        "/v1/webhooks/github",
        data=gh_body,
        content_type="application/json",
        headers={"X-Hub-Signature-256": gh_sig, "X-GitHub-Event": "workflow_run", "X-GitHub-Delivery": gh_deliv_id},
    )
    assert g_dup.status_code == 200
    assert g_dup.get_json()["status"] == "duplicate_ignored"


# ── Items 106, 107, 108: security.txt, SSE-AES256 & IAM Policies ─────────────
def test_security_txt_rfc9116():
    txt = (REPO_ROOT / "frontend" / ".well-known" / "security.txt").read_text(encoding="utf-8")
    assert "Contact: mailto:security@mlopsde.me" in txt
    assert "Canonical: https://mlopsde.me/.well-known/security.txt" in txt
    assert "Expires: 2027-12-31T23:59:59.000Z" in txt


def test_presign_s3_sse_aes256_header(monkeypatch):
    monkeypatch.setenv("S3_BUCKET", "mlops-unit-bucket")
    monkeypatch.setenv("S3_ACCESS_KEY_ID", "AKIAUNITTEST")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "unit-secret-key")
    monkeypatch.setenv("S3_REGION", "us-east-1")
    monkeypatch.setenv("S3_ENDPOINT", "https://s3.us-east-1.amazonaws.com")

    res = resilience.presign_s3_url("models/t1/defect.onnx", method="PUT", sse_aes256=True)
    assert res is not None
    assert res["headers"]["x-amz-server-side-encryption"] == "AES256"
    assert "x-amz-server-side-encryption" in res["upload_url"]


def test_iam_policy_templates_valid_and_least_privilege():
    policy_dir = REPO_ROOT / "docs" / "iam-policies"
    files = list(policy_dir.glob("*.json"))
    assert len(files) >= 3
    for pf in files:
        doc = json.loads(pf.read_text(encoding="utf-8"))
        assert doc["Version"] == "2012-10-17"
        effects = {s["Effect"] for s in doc["Statement"]}
        assert "Allow" in effects and "Deny" in effects


def test_admin_hard_delete_is_tenant_scoped(client):
    """Regression: admin ?hard=true delete must NOT wipe another tenant's models/model_blobs with same name:tag."""
    with api_mod.app.app_context():
        db = api_mod.get_db()
        admin_tok = f"adm_{os.urandom(8).hex()}"
        api_mod.db_query(
            db,
            "INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) VALUES (?, ?, ?, 'admin', 'approved', 50)",
            ("tenant_adm", hashlib.sha256(admin_tok.encode()).hexdigest(), "adm@mlopsde.me"),
            commit=True,
        )
        for tid in ("tenant_a_del", "tenant_b_keep"):
            api_mod.db_query(
                db,
                "INSERT OR REPLACE INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) VALUES (?, ?, 'shared-net', 'v1.0', 'onnx', 'all', 12, 'a'*64, '{}')"
                .replace("'a'*64", "'" + ("a" * 64) + "'"),
                (f"m_{tid}", tid),
                commit=True,
            )
            api_mod.db_query(
                db,
                "INSERT OR REPLACE INTO model_blobs (id, owner_id, name, tag, variant, kind, filename, payload_b64) VALUES (?, ?, 'shared-net', 'v1.0', 'all', 'model', 'm.onnx', 'YWJj')",
                (f"mb_{tid}", tid),
                commit=True,
            )

    r = client.delete(
        "/v1/models/shared-net/v1.0?hard=true&owner_id=tenant_a_del",
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert r.status_code == 200
    assert r.get_json()["owner_id"] == "tenant_a_del"

    with api_mod.app.app_context():
        db = api_mod.get_db()
        a_left = db.execute("SELECT COUNT(*) FROM models WHERE owner_id='tenant_a_del' AND name='shared-net'").fetchone()[0]
        b_left = db.execute("SELECT COUNT(*) FROM models WHERE owner_id='tenant_b_keep' AND name='shared-net'").fetchone()[0]
        b_blob = db.execute("SELECT COUNT(*) FROM model_blobs WHERE owner_id='tenant_b_keep' AND name='shared-net'").fetchone()[0]
        assert a_left == 0 and b_left == 1 and b_blob == 1
