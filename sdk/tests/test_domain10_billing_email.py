"""Domain 10: Billing, Metering & Transactional Email verification suite (items 109-116)."""

import hashlib
import hmac
import json
import os
import sys
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = REPO_ROOT / "sdk" / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

os.environ.setdefault("TESTING", "true")
_TMP_DB = Path(tempfile.gettempdir()) / f"mlops_domain10_{uuid.uuid4().hex[:8]}.db"
os.environ["MLOPS_DB"] = str(_TMP_DB)

import api as api_mod  # noqa: E402
import billing as billing_mod  # noqa: E402
import email_service  # noqa: E402


def _auth_csrf(client):
    c = client.get_cookie("mlops_csrf")
    return {"X-CSRF-Token": c.value} if c and c.value else {}


def _register_tenant(client, prefix="d10"):
    email = f"{prefix}_{uuid.uuid4().hex[:8]}@acme.io"
    r = client.post("/v1/auth/register", json={"name": "Owner", "email": email, "password": "StrongPassword123!"})
    assert r.status_code == 200, r.get_data(as_text=True)
    return email, r.get_json()["user"]["id"], _auth_csrf(client)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(api_mod, "DB_PATH", str(_TMP_DB))
    api_mod.app.config["TESTING"] = True
    with api_mod.app.app_context():
        api_mod.init_db()
    with api_mod.app.test_client() as c:
        yield c


# ── Item 109: Dual-Gateway Webhook Reliability & Exact Pricing Catalog ───────
def test_plan_catalog_and_dual_gateway_webhooks_unlock_tiers(client, monkeypatch):
    r_plans = client.get("/v1/billing/plans")
    assert r_plans.status_code == 200
    plans = {p["id"]: p for p in r_plans.get_json()["plans"]}
    assert plans["free"]["device_limit"] == 10
    assert plans["starter_pro"]["usd_monthly"] == 49 and plans["starter_pro"]["inr_monthly"] == 3999 and plans["starter_pro"]["device_limit"] == 25
    assert plans["growth"]["usd_monthly"] == 99 and plans["growth"]["inr_monthly"] == 7999 and plans["growth"]["device_limit"] == 50
    assert plans["team"]["usd_monthly"] == 499 and plans["team"]["device_limit"] == 500
    assert r_plans.get_json()["storage_overage_usd_per_gb"] == 0.08

    _, tenant_id, hdrs = _register_tenant(client, "gw")

    # Upgrade via plan/change MUST refuse unlocking without verified webhook
    r_up = client.post("/v1/billing/plan/change", json={"plan": "growth"}, headers=hdrs)
    assert r_up.status_code == 402
    assert r_up.get_json()["status"] == "checkout_required"

    # Razorpay webhook unlocks growth (INR ₹7,999 -> 18% GST invoice when GST-registered) strictly on verified HMAC
    rzp_secret = "rzp_d10_secret"
    monkeypatch.setenv("RAZORPAY_WEBHOOK_SECRET", rzp_secret)
    monkeypatch.setenv("MLOPS_GST_REGISTERED", "true")
    rzp_payload = json.dumps({
        "event": "subscription.activated",
        "payload": {
            "subscription": {
                "entity": {
                    "id": "sub_rzp_123",
                    "amount": 799900,
                    "notes": {"tenant_id": tenant_id, "plan": "growth"},
                }
            }
        },
    }).encode("utf-8")
    rzp_sig = hmac.new(rzp_secret.encode("utf-8"), rzp_payload, hashlib.sha256).hexdigest()

    assert client.post("/v1/billing/razorpay/webhook", data=rzp_payload, content_type="application/json", headers={"X-Razorpay-Signature": "bad"}).status_code == 401
    with patch.object(email_service, "send_invoice_email", return_value=True) as mock_inv_email:
        r_ok = client.post(
            "/v1/billing/razorpay/webhook",
            data=rzp_payload,
            content_type="application/json",
            headers={"X-Razorpay-Signature": rzp_sig, "X-Razorpay-Event-Id": "evt_d10_rzp_1"},
        )
        assert r_ok.status_code == 200
        assert mock_inv_email.called

    st = client.get("/v1/billing/status").get_json()
    assert st["tier"] == "growth"
    assert st["device_limit"] == 50

    # Verify GST-compliant INR invoice (18% GST, SAC 998314)
    invs = client.get("/v1/billing/invoices").get_json()["invoices"]
    assert len(invs) >= 1
    inv = invs[0]
    assert inv["currency"] == "INR"
    assert inv["gst_rate_pct"] == 18.0
    assert inv["sac_code"] == "998314"
    assert inv["subtotal_minor"] + inv["tax_minor"] == inv["total_minor"]
    html_resp = client.get(f"/v1/billing/invoices/{inv['invoice_number']}?format=html")
    assert html_resp.status_code == 200
    assert "Tax Invoice" in html_resp.get_data(as_text=True)

    # Self-serve downgrade works immediately without payment unlock risk
    r_down = client.post("/v1/billing/plan/change", json={"plan": "starter_pro"}, headers=hdrs)
    assert r_down.status_code == 200
    assert r_down.get_json()["device_limit"] == 25


# ── Item 110 & 112: Metering, Dunning Recovery & Daily Reconciliation ────────
def test_stripe_dunning_grace_window_and_reconcile(client, monkeypatch):
    _, tenant_id, hdrs = _register_tenant(client, "dun")
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "whsec_d10_test")

    # Seed Stripe customer via checkout.session.completed
    fake_paid = {
        "id": "evt_d10_st_paid",
        "type": "checkout.session.completed",
        "data": {"object": {"id": "cs_1", "customer": "cus_d10_1", "client_reference_id": tenant_id, "currency": "usd", "amount_total": 4900, "metadata": {"plan": "starter_pro"}}},
    }
    with patch.object(billing_mod.stripe.Webhook, "construct_event", return_value=fake_paid), \
         patch.object(email_service, "send_invoice_email", return_value=True):
        assert client.post("/v1/billing/webhook", data=b"{}", headers={"Stripe-Signature": "t=1,v1=ok"}).status_code == 200

    # Trigger invoice.payment_failed -> past_due + 7-day grace window, NOT instant downgrade
    fake_fail = {
        "id": "evt_d10_st_fail",
        "type": "invoice.payment_failed",
        "data": {"object": {"customer": "cus_d10_1", "currency": "usd", "amount_due": 4900}},
    }
    with patch.object(billing_mod.stripe.Webhook, "construct_event", return_value=fake_fail), \
         patch.object(email_service, "send_dunning_email", return_value=True) as mock_dun:
        r_fail = client.post("/v1/billing/webhook", data=b"{}", headers={"Stripe-Signature": "t=1,v1=ok"})
        assert r_fail.status_code == 200
        assert r_fail.get_json()["status"] == "dunning_scheduled"
        assert mock_dun.called

    st = client.get("/v1/billing/status").get_json()
    assert st["subscription_status"] == "past_due"
    assert st["tier"] == "starter_pro"
    assert st["dunning_stage"] == 1
    assert st["dunning_grace_until"]

    # Record metered storage (30 GB on 25 GB included -> 5 GB overage * $0.08 = $0.40) and compile minutes
    with api_mod.app.app_context():
        db = api_mod.get_db()
        api_mod._record_usage_delta(db, tenant_id, compile_minutes=12.5, hard_example_bytes=30 * (1024 ** 3))
    st_m = client.get("/v1/billing/status").get_json()
    assert st_m["usage"]["compilation_minutes"] == 12.5
    assert st_m["usage"]["storage_overage_usd"] == 0.40

    # Expire dunning grace window and run daily reconciliation -> downgrades to free (10 devices)
    with api_mod.app.app_context():
        db = api_mod.get_db()
        expired = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%S")
        api_mod.db_query(db, "UPDATE api_keys SET dunning_grace_until=? WHERE id=?", (expired, tenant_id), commit=True)
        rec = billing_mod.reconcile_billing_and_dunning(db, api_mod.db_query)
        assert tenant_id in rec["downgraded_after_dunning_grace"]

    st_after = client.get("/v1/billing/status").get_json()
    assert st_after["tier"] == "free"
    assert st_after["device_limit"] == 10


# ── Item 111: Soft Quota Warnings (80% & 100% 7-Day Grace) Before Hard 402 ───
def test_soft_quota_80_and_100_grace_before_hard_block(client):
    _, tenant_id, hdrs = _register_tenant(client, "quota")
    with patch.object(email_service, "send_quota_warning_email", return_value=True) as mock_warn:
        # Free limit = 10; register 8 devices -> triggers 80% soft warning header & email
        for i in range(8):
            r = client.post("/v1/devices/register", json={"name": f"edge-{i}", "hardware": "orin"}, headers=hdrs)
            assert r.status_code in (200, 201), r.get_data(as_text=True)
        assert mock_warn.called
        assert any(call.args[5] == 80 for call in mock_warn.call_args_list)

        # Register 9, 10, AND 11 -> 11th opens 7-day grace window instead of abruptly bricking!
        for i in range(8, 11):
            r = client.post("/v1/devices/register", json={"name": f"edge-{i}", "hardware": "orin"}, headers=hdrs)
            assert r.status_code in (200, 201), r.get_data(as_text=True)
        assert "100%-grace" in (r.headers.get("X-MLOps-Quota-Warning") or "")

    # After 7-day grace window expires, enrollment returns hard 402
    with api_mod.app.app_context():
        db = api_mod.get_db()
        expired = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%S")
        api_mod.db_query(db, "UPDATE api_keys SET quota_grace_until=? WHERE id=?", (expired, tenant_id), commit=True)
    r_block = client.post("/v1/devices/register", json={"name": "edge-blocked", "hardware": "orin"}, headers=hdrs)
    assert r_block.status_code == 402
    assert r_block.get_json()["code"] == "DEVICE_QUOTA_EXCEEDED"


# ── Items 114 & 116: Multi-Provider Email, Notification Prefs & Unsubscribe ──
def test_email_providers_and_one_click_unsubscribe(client, monkeypatch):
    monkeypatch.setenv("EMAIL_PROVIDER", "postmark")
    monkeypatch.setenv("POSTMARK_SERVER_TOKEN", "pm_unit_test_tok")
    assert email_service.get_email_provider() == "postmark"

    fake_http_resp = MagicMock()
    fake_http_resp.__enter__.return_value.read.return_value = b'{"MessageID":"pm-1"}'
    with patch.object(email_service.urllib.request, "urlopen", return_value=fake_http_resp) as mock_open:
        ok = email_service.send_transactional_email(
            "ops@acme.io",
            "Test Alert",
            "<p>Hello</p>",
            unsubscribe_url="https://mlopsde.me/v1/notifications/unsubscribe?tenant_id=t1&category=marketing_email&token=abc",
        )
        assert ok is True
        sent_req = mock_open.call_args.args[0]
        sent_body = json.loads(sent_req.data.decode("utf-8"))
        hdr_names = {h["Name"] for h in sent_body["Headers"]}
        assert "List-Unsubscribe" in hdr_names and "List-Unsubscribe-Post" in hdr_names

    _, tenant_id, hdrs = _register_tenant(client, "pref")
    r_put = client.put(
        "/v1/notifications/preferences",
        json={"drift_email": True, "rollback_email": False, "slack_webhook": False, "marketing_email": True},
        headers=hdrs,
    )
    assert r_put.status_code == 200
    assert r_put.get_json()["marketing_email"] is True
    assert r_put.get_json()["slack_webhook"] is False

    # Forged unsubscribe token rejected
    r_bad = client.post(f"/v1/notifications/unsubscribe?tenant_id={tenant_id}&category=marketing_email&token=deadbeef")
    assert r_bad.status_code == 401

    # Valid HMAC RFC 8058 one-click unsubscribe flips marketing_email=False without touching drift_email
    tok = email_service.generate_unsubscribe_token(tenant_id, "marketing_email")
    r_unsub = client.post(f"/v1/notifications/unsubscribe?tenant_id={tenant_id}&category=marketing_email&token={tok}")
    assert r_unsub.status_code == 200
    prefs = client.get("/v1/notifications/preferences").get_json()
    assert prefs["marketing_email"] is False
    assert prefs["drift_email"] is True


def test_smtp_fallback_provider_detection_and_headers(monkeypatch):
    monkeypatch.delenv("EMAIL_PROVIDER", raising=False)
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.delenv("POSTMARK_SERVER_TOKEN", raising=False)
    monkeypatch.delenv("AWS_SES_REGION", raising=False)
    monkeypatch.setattr(email_service.resend, "api_key", "")
    monkeypatch.setenv("SMTP_SERVER", "smtp.example.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USERNAME", "mailer@mlopsde.me")
    monkeypatch.setenv("SMTP_PASSWORD", "unit-test-smtp-pass")
    assert email_service.get_email_provider() == "smtp"

    import smtplib
    mock_smtp = MagicMock()
    with patch.object(smtplib, "SMTP", return_value=mock_smtp):
        ok = email_service.send_transactional_email(
            "ops@acme.io",
            "SMTP Live Check",
            "<p>Alert</p>",
            text_body="Alert",
            unsubscribe_url="https://mlopsde.me/v1/notifications/unsubscribe?tenant_id=t1&category=marketing_email&token=abc",
        )
        assert ok is True
        assert mock_smtp.send_message.called
        sent_msg = mock_smtp.send_message.call_args.args[0]
        assert sent_msg["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
