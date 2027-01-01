"""Dual-gateway billing (Stripe USD + Razorpay INR), dunning recovery, metering & GST/tax invoices.

Security invariant: Paid tiers are unlocked ONLY inside cryptographically verified backend
webhook handlers (/v1/billing/webhook and /v1/billing/razorpay/webhook) — never from
frontend checkout redirects.
"""

import base64
import hashlib
import hmac
import html as _html
import json
import os
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import stripe
from flask import Blueprint, jsonify, make_response, request
from validators import clean_env as _clean_env


billing_bp = Blueprint("billing", __name__)

stripe.api_key = _clean_env("STRIPE_SECRET_KEY", "") or None


def _stripe_configured() -> bool:
    return bool(stripe.api_key)
stripe.max_network_retries = 1
try:
    _stripe_timeout = max(2.0, min(20.0, float(_clean_env("STRIPE_TIMEOUT_S", "10"))))
    if hasattr(stripe, "http_client") and hasattr(stripe.http_client, "RequestsClient"):
        stripe.default_http_client = stripe.http_client.RequestsClient(timeout=_stripe_timeout)
except Exception:
    pass
FRONTEND_URL = _clean_env("FRONTEND_URL", "https://mlopsde.me") or "https://mlopsde.me"

STORAGE_OVERAGE_USD_PER_GB = 0.08
GRACE_WINDOW_DAYS = 7
DEFAULT_GST_RATE_PCT = 18.0
DEFAULT_SAC_CODE = "998314"


def _is_gst_registered() -> bool:
    """Safe default False so unregistered individual founders never charge GST illegally."""
    raw = _clean_env("MLOPS_GST_REGISTERED", "").lower()
    return raw in ("1", "true", "yes", "on")

PLAN_CATALOG: Dict[str, Dict[str, Any]] = {
    "free": {
        "id": "free",
        "label": "Free",
        "usd_monthly": 0,
        "usd_cents": 0,
        "inr_monthly": 0,
        "inr_paise": 0,
        "device_limit": 10,
        "storage_gb_included": 2.0,
        "compile_minutes_included": 30.0,
    },
    "starter_pro": {
        "id": "starter_pro",
        "label": "Starter Pro",
        "usd_monthly": 49,
        "usd_cents": 4900,
        "inr_monthly": 3999,
        "inr_paise": 399900,
        "device_limit": 25,
        "storage_gb_included": 25.0,
        "compile_minutes_included": 200.0,
    },
    "growth": {
        "id": "growth",
        "label": "Growth",
        "usd_monthly": 99,
        "usd_cents": 9900,
        "inr_monthly": 7999,
        "inr_paise": 799900,
        "device_limit": 50,
        "storage_gb_included": 100.0,
        "compile_minutes_included": 600.0,
    },
    "team": {
        "id": "team",
        "label": "Fleet / Team",
        "usd_monthly": 499,
        "usd_cents": 49900,
        "inr_monthly": 41999,
        "inr_paise": 4199900,
        "device_limit": 500,
        "storage_gb_included": 500.0,
        "compile_minutes_included": 3000.0,
    },
}

_PLAN_ALIASES = {
    "free": "free",
    "starter": "free",
    "pro": "starter_pro",
    "starter_pro": "starter_pro",
    "growth": "growth",
    "team": "team",
    "fleet": "team",
    "enterprise": "team",
}

_PLAN_ORDER = {"free": 0, "starter_pro": 1, "growth": 2, "team": 3}


def normalize_plan(raw_plan: str) -> Optional[str]:
    return _PLAN_ALIASES.get(str(raw_plan or "").strip().lower())


def plan_device_limit(plan_id: str) -> int:
    norm = normalize_plan(plan_id) or "free"
    return int(PLAN_CATALOG[norm]["device_limit"])


def _utcnow_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


def _grace_iso(days: int = GRACE_WINDOW_DAYS) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%S")


def _parse_iso_dt(val: Any) -> Optional[datetime]:
    if not val:
        return None
    s = str(val).strip().replace("Z", "").replace(" ", "T")
    if "." in s:
        s = s.split(".", 1)[0]
    try:
        return datetime.fromisoformat(s).replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _get_breaker(name: str):
    try:
        from resilience import CircuitOpenError, get_breaker
        return get_breaker(name, failure_threshold=3, reset_timeout_s=30.0), CircuitOpenError
    except Exception:
        return None, RuntimeError


def _get_api_helpers():
    import sys
    try:
        from flask import current_app
        app_mod_name = getattr(current_app, "import_name", "")
        if app_mod_name:
            mod = sys.modules.get(app_mod_name)
            if mod is not None and all(hasattr(mod, k) for k in ("get_db", "require_auth", "db_query")):
                return mod.get_db, mod.require_auth, mod.db_query
    except Exception:
        pass
    for mod_name in ("index", "api", "sdk.server.api", "__main__"):
        mod = sys.modules.get(mod_name)
        if mod is not None and all(hasattr(mod, k) for k in ("get_db", "require_auth", "db_query")):
            return mod.get_db, mod.require_auth, mod.db_query
    try:
        from index import db_query, get_db, require_auth
    except ImportError:
        from api import db_query, get_db, require_auth
    return get_db, require_auth, db_query


def _razorpay_configured() -> bool:
    return bool(_clean_env("RAZORPAY_KEY_ID") and _clean_env("RAZORPAY_KEY_SECRET"))


def _get_email_module():
    try:
        import email_service
        return email_service
    except ImportError:
        try:
            from sdk.server import email_service
            return email_service
        except Exception:
            return None


def _row_dict(row: Any) -> Dict[str, Any]:
    if not row:
        return {}
    return dict(row) if isinstance(row, dict) else {}


def _get_tenant_usage_snapshot(db, db_query, tenant_id: str, plan_id: str) -> Dict[str, Any]:
    plan = PLAN_CATALOG.get(normalize_plan(plan_id) or "free", PLAN_CATALOG["free"])
    dev_row = db_query(db, "SELECT COUNT(*) AS cnt FROM devices WHERE owner_id = ? AND deleted_at IS NULL", (tenant_id,), fetchone=True)
    active_devices = int((dev_row.get("cnt") if isinstance(dev_row, dict) else dev_row[0]) if dev_row else 0)

    comp_min = 0.0
    storage_bytes = 0
    try:
        usage_row = db_query(
            db,
            "SELECT COALESCE(SUM(compilation_minutes), 0) AS cm, COALESCE(SUM(hard_example_bytes), 0) AS sb FROM usage_records WHERE tenant_id = ?",
            (tenant_id,),
            fetchone=True,
        )
        if usage_row:
            if isinstance(usage_row, dict):
                comp_min = float(usage_row.get("cm") or 0.0)
                storage_bytes = int(usage_row.get("sb") or 0)
            else:
                comp_min = float(usage_row[0] or 0.0)
                storage_bytes = int(usage_row[1] or 0)
    except Exception:
        pass

    storage_gb = round(storage_bytes / (1024 ** 3), 4)
    included_gb = float(plan["storage_gb_included"])
    overage_gb = max(0.0, storage_gb - included_gb)
    overage_usd = round(overage_gb * STORAGE_OVERAGE_USD_PER_GB, 2)
    return {
        "active_devices": active_devices,
        "storage_gb_included": included_gb,
        "compile_minutes_included": float(plan["compile_minutes_included"]),
        "compilation_minutes": round(comp_min, 2),
        "hard_example_bytes": storage_bytes,
        "hard_example_storage_gb": storage_gb,
        "storage_overage_gb": round(overage_gb, 4),
        "storage_overage_usd": overage_usd,
        "storage_rate_usd_per_gb": STORAGE_OVERAGE_USD_PER_GB,
    }


def _record_invoice(
    db,
    db_query,
    tenant_id: str,
    gateway: str,
    gateway_ref: str,
    plan_id: str,
    currency: str,
    total_minor: int,
    status: str = "paid",
    period_label: str = "",
) -> Dict[str, Any]:
    norm_plan = normalize_plan(plan_id) or "starter_pro"
    curr = currency.upper()
    if not period_label:
        period_label = datetime.now(timezone.utc).strftime("%Y-%m")
    tenant = _row_dict(
        db_query(
            db,
            "SELECT name, billing_legal_name, billing_gstin, billing_country FROM api_keys WHERE id = ?",
            (tenant_id,),
            fetchone=True,
        )
    )
    country = str(tenant.get("billing_country") or ("IN" if curr == "INR" else "US")).upper()
    gst_registered = _is_gst_registered()
    gst_rate = DEFAULT_GST_RATE_PCT if (gst_registered and (curr == "INR" or country == "IN")) else 0.0
    if gst_rate > 0:
        subtotal_minor = int(round(total_minor / (1.0 + gst_rate / 100.0)))
        tax_minor = max(0, total_minor - subtotal_minor)
    else:
        subtotal_minor = total_minor
        tax_minor = 0

    inv_id = f"inv_{uuid.uuid4().hex[:12]}"
    inv_num = f"MLOPS-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"
    legal_name = str(tenant.get("billing_legal_name") or tenant.get("name") or "")
    gstin = str(tenant.get("billing_gstin") or "")

    db_query(
        db,
        """INSERT INTO billing_invoices
           (id, invoice_number, tenant_id, gateway, gateway_ref, plan, currency,
            subtotal_minor, tax_minor, total_minor, gst_rate_pct, sac_code,
            customer_legal_name, customer_gstin, status, period_label)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            inv_id,
            inv_num,
            tenant_id,
            gateway,
            gateway_ref,
            norm_plan,
            curr,
            subtotal_minor,
            tax_minor,
            total_minor,
            gst_rate,
            DEFAULT_SAC_CODE,
            legal_name,
            gstin,
            status,
            period_label,
        ),
        commit=True,
    )

    if status == "paid":
        email_mod = _get_email_module()
        to_email = str(tenant.get("name") or "")
        if email_mod and "@" in to_email:
            sym = "₹" if curr == "INR" else "$"
            total_disp = f"{sym}{total_minor / 100:.2f} {curr}"
            tax_note = (
                f"Includes {gst_rate:g}% GST (SAC {DEFAULT_SAC_CODE})"
                if gst_rate > 0
                else (
                    f"Zero-rated export of services (SAC {DEFAULT_SAC_CODE})"
                    if gst_registered
                    else "Bill of Supply — not GST-registered (0% GST charged)"
                )
            )
            email_mod.send_invoice_email(to_email, tenant_id, inv_num, total_disp, tax_note)

    return {
        "id": inv_id,
        "invoice_number": inv_num,
        "currency": curr,
        "subtotal_minor": subtotal_minor,
        "tax_minor": tax_minor,
        "total_minor": total_minor,
        "gst_rate_pct": gst_rate,
        "sac_code": DEFAULT_SAC_CODE,
        "status": status,
    }


def _apply_dunning_event(db, db_query, tenant_id: str, amount_display: str = "") -> Tuple[int, str]:
    row = _row_dict(
        db_query(
            db,
            "SELECT name, dunning_stage, past_due_since, dunning_grace_until FROM api_keys WHERE id = ?",
            (tenant_id,),
            fetchone=True,
        )
    )
    stage = int(row.get("dunning_stage") or 0) + 1
    past_due = str(row.get("past_due_since") or _utcnow_iso())
    existing_grace = str(row.get("dunning_grace_until") or "").strip()
    grace_until = existing_grace if _parse_iso_dt(existing_grace) else _grace_iso(GRACE_WINDOW_DAYS)

    db_query(
        db,
        "UPDATE api_keys SET subscription_status='past_due', dunning_stage=?, past_due_since=?, dunning_grace_until=? WHERE id=?",
        (stage, past_due, grace_until, tenant_id),
        commit=True,
    )

    email_mod = _get_email_module()
    to_email = str(row.get("name") or "")
    if email_mod and "@" in to_email:
        email_mod.send_dunning_email(to_email, tenant_id, stage, grace_until, amount_display=amount_display)
    return stage, grace_until


def reconcile_billing_and_dunning(db, db_query) -> Dict[str, Any]:
    """Daily reconciliation: snapshot usage_records, flag 80%/100% soft warnings, downgrade expired dunning grace windows."""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now = datetime.now(timezone.utc)
    tenants = db_query(
        db,
        "SELECT id, name, subscription_tier, subscription_status, device_limit, dunning_grace_until, quota_grace_until, quota_last_warned_pct FROM api_keys",
        fetchall=True,
    ) or []
    reconciled = 0
    downgraded: List[str] = []
    warned_80: List[str] = []
    warned_100: List[str] = []
    email_mod = _get_email_module()

    for raw in tenants:
        t = _row_dict(raw)
        tid = str(t.get("id") or "")
        if not tid:
            continue
        plan_id = normalize_plan(t.get("subscription_tier") or "free") or "free"
        limit = int(t.get("device_limit") or plan_device_limit(plan_id))
        snap = _get_tenant_usage_snapshot(db, db_query, tid, plan_id)

        existing = db_query(
            db,
            "SELECT id FROM usage_records WHERE tenant_id=? AND usage_date=?",
            (tid, today),
            fetchone=True,
        )
        if existing:
            db_query(
                db,
                "UPDATE usage_records SET active_devices=?, storage_overage_usd=?, reconciled_at=CURRENT_TIMESTAMP WHERE tenant_id=? AND usage_date=?",
                (snap["active_devices"], snap["storage_overage_usd"], tid, today),
                commit=True,
            )
        else:
            db_query(
                db,
                "INSERT INTO usage_records (id, tenant_id, usage_date, active_devices, compilation_minutes, hard_example_bytes, storage_overage_usd) VALUES (?, ?, ?, ?, 0, 0, ?)",
                (f"ur_{uuid.uuid4().hex[:12]}", tid, today, snap["active_devices"], snap["storage_overage_usd"]),
                commit=True,
            )
        reconciled += 1

        # Downgrade strictly AFTER 7-day dunning grace window expires
        dunning_grace = _parse_iso_dt(t.get("dunning_grace_until"))
        if str(t.get("subscription_status") or "") == "past_due" and dunning_grace and now > dunning_grace:
            db_query(
                db,
                "UPDATE api_keys SET subscription_tier='free', subscription_status='canceled', device_limit=10, dunning_stage=0, past_due_since=NULL, dunning_grace_until=NULL WHERE id=?",
                (tid,),
                commit=True,
            )
            downgraded.append(tid)
            continue

        # Soft quota warnings at 80% and 100%
        if limit > 0:
            pct = int((snap["active_devices"] * 100) / limit)
            last_warn = int(t.get("quota_last_warned_pct") or 0)
            to_email = str(t.get("name") or "")
            if pct >= 100 and last_warn < 100:
                q_grace = str(t.get("quota_grace_until") or "").strip() or _grace_iso(GRACE_WINDOW_DAYS)
                db_query(
                    db,
                    "UPDATE api_keys SET quota_grace_until=?, quota_last_warned_pct=100 WHERE id=?",
                    (q_grace, tid),
                    commit=True,
                )
                warned_100.append(tid)
                if email_mod and "@" in to_email:
                    email_mod.send_quota_warning_email(to_email, tid, "devices", snap["active_devices"], limit, 100, grace_until=q_grace)
            elif 80 <= pct < 100 and last_warn < 80:
                db_query(db, "UPDATE api_keys SET quota_last_warned_pct=80 WHERE id=?", (tid,), commit=True)
                warned_80.append(tid)
                if email_mod and "@" in to_email:
                    email_mod.send_quota_warning_email(to_email, tid, "devices", snap["active_devices"], limit, 80)

    return {
        "reconciled_tenants": reconciled,
        "date": today,
        "downgraded_after_dunning_grace": downgraded,
        "warned_80_pct": warned_80,
        "warned_100_pct_grace": warned_100,
    }


def verify_razorpay_signature(payload: bytes, sig_header: str, secret: str) -> bool:
    """Verify Razorpay X-Razorpay-Signature (hex HMAC-SHA256) in constant time."""
    if not secret or not sig_header or not isinstance(payload, (bytes, bytearray)):
        return False
    expected = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig_header.strip().lower())


def verify_github_signature(payload: bytes, sig_header: str, secret: str) -> bool:
    """Verify GitHub X-Hub-Signature-256 ('sha256=<hex>' HMAC-SHA256) in constant time."""
    if not secret or not sig_header or not isinstance(payload, (bytes, bytearray)):
        return False
    hdr = sig_header.strip()
    if not hdr.lower().startswith("sha256="):
        return False
    provided = hdr.split("=", 1)[1].strip().lower()
    expected = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, provided)


def _record_idem(db, db_query, tenant_scope: str, path: str, idem_key: str) -> bool:
    """Return True if duplicate (already processed), False if newly recorded."""
    if not idem_key:
        return False
    try:
        existing = db_query(
            db,
            "SELECT idem_key FROM idempotency_keys WHERE tenant_id=? AND path=? AND idem_key=?",
            (tenant_scope, path, idem_key),
            fetchone=True,
        )
        if existing:
            return True
        db_query(
            db,
            "INSERT INTO idempotency_keys (tenant_id, path, idem_key, method, status_code, response_body) VALUES (?, ?, ?, 'POST', 200, ?)",
            (tenant_scope, path, idem_key, '{"status":"success"}'),
            commit=True,
        )
    except Exception as e:
        if "unique" in str(e).lower() or "duplicate" in str(e).lower():
            return True
    return False


@billing_bp.route("/plans", methods=["GET"])
def list_plans():
    gst_registered = _is_gst_registered()
    return jsonify({
        "plans": list(PLAN_CATALOG.values()),
        "storage_overage_usd_per_gb": STORAGE_OVERAGE_USD_PER_GB,
        "gst_registered": gst_registered,
        "gst_rate_india_pct": DEFAULT_GST_RATE_PCT if gst_registered else 0.0,
        "sac_code": DEFAULT_SAC_CODE,
        "grace_window_days": GRACE_WINDOW_DAYS,
        "trial_days": {"stripe": 14, "razorpay": 0},
        "gateways": {
            "stripe": _stripe_configured(),
            "razorpay": _razorpay_configured(),
        },
    })


@billing_bp.route("/checkout", methods=["POST"])
def create_checkout_session():
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        if getattr(g, "user_id", "") == "key_demo":
            return jsonify({"error": "Demo sandbox accounts cannot open billing checkouts. Register a real account."}), 403
        if getattr(g, "auth_mode", "") == "device_token" or (not getattr(g, "is_admin", False) and getattr(g, "tenant_role", "viewer") not in ("owner", "admin")):
            return jsonify({"error": "Forbidden — Workspace Owner or Admin role required for billing.", "code": "FORBIDDEN_ROLE"}), 403
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        user = db_query(db, "SELECT id, name, stripe_customer_id FROM api_keys WHERE id = ?", (tenant_id,), fetchone=True)
        if not user:
            return jsonify({"error": "User not found"}), 404

        data = request.get_json(silent=True) or {}
        plan = normalize_plan(data.get("plan", "starter_pro"))
        if not plan or plan == "free":
            return jsonify({"error": "Invalid paid plan selected. Choose starter_pro, growth, or team."}), 400

        if not _stripe_configured():
            try:
                db_query(
                    db,
                    "INSERT INTO audit_log (id, owner_id, event_type, device_id, status, msg) VALUES (?, ?, 'billing_upgrade_request', 'workspace', 'pending', ?)",
                    (f"ev_{uuid.uuid4().hex[:12]}", tenant_id, f"Stripe upgrade requested: {plan} by {user.get('name')}"),
                    commit=True,
                )
            except Exception:
                pass
            return jsonify({
                "status": "request_logged",
                "gateway": "stripe",
                "plan": plan,
                "amount_usd": PLAN_CATALOG[plan]["usd_monthly"],
                "stripe_configured": False,
                "message": f"Upgrade request for '{plan.upper()}' logged. Paid tier unlocks strictly after verified webhook settlement.",
            }), 200

        try:
            prices = {
                "starter_pro": _clean_env("STRIPE_PRICE_STARTER_PRO", "price_starter_pro_monthly"),
                "growth": _clean_env("STRIPE_PRICE_GROWTH", "price_growth_monthly"),
                "team": _clean_env("STRIPE_PRICE_TEAM", "price_team_monthly"),
            }
            price_id = prices.get(plan)
            if not price_id:
                return jsonify({"error": "Invalid plan selected"}), 400

            session_params: Dict[str, Any] = {
                "payment_method_types": ["card"],
                "line_items": [{"price": price_id, "quantity": 1}],
                "mode": "subscription",
                "success_url": f"{FRONTEND_URL}/dashboard?billing=pending&session_id={{CHECKOUT_SESSION_ID}}",
                "cancel_url": f"{FRONTEND_URL}/dashboard?billing=canceled",
                "client_reference_id": user["id"],
                "metadata": {"plan": plan, "tenant_id": user["id"]},
                "subscription_data": {"trial_period_days": 14, "metadata": {"plan": plan, "tenant_id": user["id"]}},
            }
            if user.get("stripe_customer_id"):
                session_params["customer"] = user["stripe_customer_id"]
            else:
                session_params["customer_email"] = user["name"]

            breaker, _ = _get_breaker("stripe")
            checkout_session = breaker.call(lambda: stripe.checkout.Session.create(**session_params)) if breaker else stripe.checkout.Session.create(**session_params)
            return jsonify({"url": checkout_session.url, "gateway": "stripe", "plan": plan})
        except Exception as e:
            if type(e).__name__ == "CircuitOpenError":
                return jsonify({"error": "Billing provider temporarily unavailable. Please retry shortly.", "code": "UPSTREAM_UNAVAILABLE"}), 503
            print(f"[Billing] Stripe checkout error: {e}")
            return jsonify({"error": "Unable to initiate Stripe checkout session"}), 500

    return _inner()


@billing_bp.route("/razorpay/checkout", methods=["POST"])
def create_razorpay_checkout():
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        if getattr(g, "user_id", "") == "key_demo":
            return jsonify({"error": "Demo sandbox accounts cannot open billing checkouts. Register a real account."}), 403
        if getattr(g, "auth_mode", "") == "device_token" or (not getattr(g, "is_admin", False) and getattr(g, "tenant_role", "viewer") not in ("owner", "admin")):
            return jsonify({"error": "Forbidden — Workspace Owner or Admin role required for billing.", "code": "FORBIDDEN_ROLE"}), 403
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        data = request.get_json(silent=True) or {}
        plan = normalize_plan(data.get("plan", "starter_pro"))
        if not plan or plan == "free":
            return jsonify({"error": "Invalid paid plan selected. Choose starter_pro, growth, or team."}), 400

        if not _razorpay_configured():
            return jsonify({
                "status": "request_logged",
                "gateway": "razorpay",
                "plan": plan,
                "amount_inr": PLAN_CATALOG[plan]["inr_monthly"],
                "razorpay_configured": False,
                "message": "Razorpay credentials not configured. Paid tier unlocks strictly after verified Razorpay webhook settlement.",
            }), 200

        plan_env = {
            "starter_pro": _clean_env("RAZORPAY_PLAN_STARTER_PRO"),
            "growth": _clean_env("RAZORPAY_PLAN_GROWTH"),
            "team": _clean_env("RAZORPAY_PLAN_TEAM"),
        }
        rzp_plan_id = plan_env.get(plan)
        if not rzp_plan_id:
            return jsonify({"error": f"RAZORPAY_PLAN_{plan.upper()} is not configured"}), 503

        key_id = _clean_env("RAZORPAY_KEY_ID")
        key_secret = _clean_env("RAZORPAY_KEY_SECRET")
        auth_b64 = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
        payload = {
            "plan_id": rzp_plan_id,
            "total_count": 120,
            "quantity": 1,
            "customer_notify": 1,
            "notes": {"tenant_id": tenant_id, "plan": plan},
        }
        breaker, _ = _get_breaker("razorpay")

        def _call():
            req = urllib.request.Request(
                "https://api.razorpay.com/v1/subscriptions",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Authorization": f"Basic {auth_b64}", "Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                return json.loads(resp.read().decode("utf-8"))

        try:
            sub = breaker.call(_call) if breaker else _call()
            sub_id = str(sub.get("id") or "")
            if sub_id:
                db_query(db, "UPDATE api_keys SET razorpay_subscription_id=? WHERE id=?", (sub_id, tenant_id), commit=True)
            return jsonify({
                "gateway": "razorpay",
                "plan": plan,
                "subscription_id": sub_id,
                "short_url": sub.get("short_url") or "",
                "amount_inr": PLAN_CATALOG[plan]["inr_monthly"],
            })
        except Exception as e:
            if type(e).__name__ == "CircuitOpenError":
                return jsonify({"error": "Razorpay temporarily unavailable. Please retry shortly.", "code": "UPSTREAM_UNAVAILABLE"}), 503
            print(f"[Billing] Razorpay checkout error: {e}")
            return jsonify({"error": "Unable to initiate Razorpay subscription"}), 500

    return _inner()


@billing_bp.route("/razorpay/cancel", methods=["POST"])
def cancel_razorpay_subscription():
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        if getattr(g, "auth_mode", "") == "device_token" or (not getattr(g, "is_admin", False) and getattr(g, "tenant_role", "viewer") not in ("owner", "admin")):
            return jsonify({"error": "Forbidden — Workspace Owner or Admin role required for billing.", "code": "FORBIDDEN_ROLE"}), 403
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        row = _row_dict(db_query(db, "SELECT razorpay_subscription_id FROM api_keys WHERE id = ?", (tenant_id,), fetchone=True))
        sub_id = str(row.get("razorpay_subscription_id") or "").strip()
        if not sub_id:
            return jsonify({"error": "No active Razorpay subscription found for this workspace."}), 404
        if not _razorpay_configured():
            return jsonify({"error": "Razorpay API credentials are not configured in this environment. Email billing@mlopsde.me to cancel."}), 503

        key_id = _clean_env("RAZORPAY_KEY_ID")
        key_secret = _clean_env("RAZORPAY_KEY_SECRET")
        auth_b64 = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
        payload = json.dumps({"cancel_at_cycle_end": 1}).encode("utf-8")
        breaker, _ = _get_breaker("razorpay")

        def _call():
            req = urllib.request.Request(
                f"https://api.razorpay.com/v1/subscriptions/{urllib.parse.quote(sub_id, safe='')}/cancel",
                data=payload,
                headers={"Authorization": f"Basic {auth_b64}", "Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                return json.loads(resp.read().decode("utf-8"))

        try:
            res = breaker.call(_call) if breaker else _call()
            db_query(db, "UPDATE api_keys SET subscription_status='canceling' WHERE id=?", (tenant_id,), commit=True)
            return jsonify({"status": "canceling", "gateway": "razorpay", "subscription_id": sub_id, "cancel_at_cycle_end": True, "remote_status": res.get("status")})
        except Exception as e:
            if type(e).__name__ == "CircuitOpenError":
                return jsonify({"error": "Razorpay temporarily unavailable. Please retry shortly.", "code": "UPSTREAM_UNAVAILABLE"}), 503
            print(f"[Billing] Razorpay cancel error: {e}")
            return jsonify({"error": "Unable to cancel Razorpay subscription right now. Email billing@mlopsde.me."}), 500

    return _inner()


@billing_bp.route("/portal", methods=["POST"])
def create_portal_session():
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        if getattr(g, "auth_mode", "") == "device_token" or (not getattr(g, "is_admin", False) and getattr(g, "tenant_role", "viewer") not in ("owner", "admin")):
            return jsonify({"error": "Forbidden — Workspace Owner or Admin role required for billing.", "code": "FORBIDDEN_ROLE"}), 403
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        user = db_query(db, "SELECT stripe_customer_id, razorpay_subscription_id FROM api_keys WHERE id = ?", (tenant_id,), fetchone=True)
        if not user or not user.get("stripe_customer_id"):
            if user and user.get("razorpay_subscription_id"):
                return jsonify({"error": "This workspace uses Razorpay INR billing. Use Cancel Razorpay Subscription or email billing@mlopsde.me.", "gateway": "razorpay"}), 400
            return jsonify({"error": "No active billing profile found. Subscribe with Stripe (USD) or Razorpay (INR) first."}), 400
        if not _stripe_configured():
            return jsonify({"error": "Stripe billing portal is not enabled in this environment."}), 503
        try:
            breaker, _ = _get_breaker("stripe")
            portal_session = (
                breaker.call(lambda: stripe.billing_portal.Session.create(customer=user["stripe_customer_id"], return_url=f"{FRONTEND_URL}/dashboard"))
                if breaker
                else stripe.billing_portal.Session.create(customer=user["stripe_customer_id"], return_url=f"{FRONTEND_URL}/dashboard")
            )
            return jsonify({"url": portal_session.url})
        except Exception as e:
            if type(e).__name__ == "CircuitOpenError":
                return jsonify({"error": "Billing provider temporarily unavailable. Please retry shortly.", "code": "UPSTREAM_UNAVAILABLE"}), 503
            print(f"[Billing] Portal creation error: {e}")
            return jsonify({"error": "Unable to open Stripe billing portal"}), 500

    return _inner()


@billing_bp.route("/plan/change", methods=["POST"])
def change_plan():
    """Self-serve downgrade executes immediately; paid upgrades redirect to verified gateway checkout."""
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        if getattr(g, "auth_mode", "") == "device_token" or (not getattr(g, "is_admin", False) and getattr(g, "tenant_role", "viewer") not in ("owner", "admin")):
            return jsonify({"error": "Forbidden — Workspace Owner or Admin role required.", "code": "FORBIDDEN_ROLE"}), 403
        data = request.get_json(silent=True) or {}
        target = normalize_plan(data.get("plan", ""))
        if not target:
            return jsonify({"error": "Invalid plan. Choose free, starter_pro, growth, or team."}), 400
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        row = _row_dict(db_query(db, "SELECT subscription_tier FROM api_keys WHERE id = ?", (tenant_id,), fetchone=True))
        current = normalize_plan(row.get("subscription_tier") or "free") or "free"
        if _PLAN_ORDER[target] > _PLAN_ORDER[current]:
            return jsonify({
                "status": "checkout_required",
                "current_plan": current,
                "target_plan": target,
                "message": "Upgrades require verified Stripe or Razorpay payment webhook confirmation.",
            }), 402
        new_limit = PLAN_CATALOG[target]["device_limit"]
        db_query(
            db,
            "UPDATE api_keys SET subscription_tier=?, device_limit=?, subscription_status=?, quota_last_warned_pct=0 WHERE id=?",
            (target, new_limit, "active" if target != "free" else "free", tenant_id),
            commit=True,
        )
        return jsonify({"status": "downgraded", "plan": target, "device_limit": new_limit})

    return _inner()


@billing_bp.route("/profile", methods=["PUT"])
def update_billing_profile():
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        if getattr(g, "auth_mode", "") == "device_token" or (not getattr(g, "is_admin", False) and getattr(g, "tenant_role", "viewer") not in ("owner", "admin")):
            return jsonify({"error": "Forbidden — Workspace Owner or Admin role required.", "code": "FORBIDDEN_ROLE"}), 403
        data = request.get_json(silent=True) or {}
        legal_name = str(data.get("billing_legal_name") or "").strip()[:120]
        gstin = str(data.get("billing_gstin") or "").strip().upper()[:20]
        country = str(data.get("billing_country") or "US").strip().upper()[:2]
        if gstin and (len(gstin) != 15 or not gstin.isalnum()):
            return jsonify({"error": "GSTIN must be a valid 15-character alphanumeric identifier"}), 400
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        db_query(
            db,
            "UPDATE api_keys SET billing_legal_name=?, billing_gstin=?, billing_country=? WHERE id=?",
            (legal_name, gstin, country, tenant_id),
            commit=True,
        )
        return jsonify({"success": True, "billing_legal_name": legal_name, "billing_gstin": gstin, "billing_country": country})

    return _inner()


@billing_bp.route("/invoices", methods=["GET"])
def list_invoices():
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        rows = db_query(
            db,
            """SELECT id, invoice_number, gateway, plan, currency, subtotal_minor, tax_minor, total_minor,
                      gst_rate_pct, sac_code, customer_legal_name, customer_gstin, status, period_label, created_at
               FROM billing_invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100""",
            (tenant_id,),
            fetchall=True,
        ) or []
        return jsonify({"invoices": [_row_dict(r) for r in rows]})

    return _inner()


@billing_bp.route("/invoices/<invoice_ref>", methods=["GET"])
def get_invoice(invoice_ref: str):
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        db = get_db()
        tenant_id = getattr(g, "tenant_id", g.user_id)
        inv = _row_dict(
            db_query(
                db,
                "SELECT * FROM billing_invoices WHERE (id = ? OR invoice_number = ?) AND tenant_id = ?",
                (invoice_ref, invoice_ref, tenant_id),
                fetchone=True,
            )
        )
        if not inv:
            return jsonify({"error": "Invoice not found"}), 404
        if (request.args.get("format") or "").lower() != "html":
            return jsonify(inv)

        gst_registered = _is_gst_registered()
        seller_name = _clean_env("SELLER_LEGAL_NAME", "mlopsde.me (operated by Raghunathareddy GR)")
        seller_gstin = _clean_env("SELLER_GSTIN", "")
        curr = str(inv.get("currency") or "USD").upper()
        sym = "₹" if curr == "INR" else "$"
        sub = int(inv.get("subtotal_minor") or 0) / 100.0
        tax = int(inv.get("tax_minor") or 0) / 100.0
        tot = int(inv.get("total_minor") or 0) / 100.0
        rate = float(inv.get("gst_rate_pct") or 0.0)
        doc_title = "Tax Invoice" if (gst_registered and rate > 0) else "Invoice / Bill of Supply"
        tax_label = (
            f"GST ({rate:g}% — IGST/CGST+SGST, SAC {inv.get('sac_code') or DEFAULT_SAC_CODE})"
            if rate > 0
            else (
                f"Tax (0% Export of Services, SAC {inv.get('sac_code') or DEFAULT_SAC_CODE})"
                if gst_registered
                else "GST (0% — Not GST-registered / Bill of Supply)"
            )
        )
        seller_gstin_html = f" (GSTIN: {_html.escape(seller_gstin)})" if (gst_registered and seller_gstin) else " (Not GST-registered)"
        html_doc = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>{doc_title} {_html.escape(str(inv['invoice_number']))}</title>
<style>body{{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:24px;color:#111214;}}
table{{width:100%;border-collapse:collapse;margin-top:20px;}}th,td{{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left;}}</style>
</head><body>
<h1>{doc_title}</h1>
<p><strong>Invoice #:</strong> {_html.escape(str(inv['invoice_number']))}<br>
<strong>Period:</strong> {_html.escape(str(inv.get('period_label') or ''))}<br>
<strong>Status:</strong> {_html.escape(str(inv.get('status') or 'paid').upper())}</p>
<p><strong>Seller:</strong> {_html.escape(seller_name)}{seller_gstin_html}<br>
<strong>Customer:</strong> {_html.escape(str(inv.get('customer_legal_name') or ''))}
{(' · GSTIN: ' + _html.escape(str(inv['customer_gstin']))) if inv.get('customer_gstin') else ''}</p>
<table><tr><th>Description</th><th>SAC</th><th style="text-align:right">Amount</th></tr>
<tr><td>mlopsde.me {_html.escape(str(inv['plan']).upper())} Plan ({_html.escape(str(inv['gateway']).upper())})</td><td>{_html.escape(str(inv.get('sac_code') or DEFAULT_SAC_CODE))}</td><td style="text-align:right">{sym}{sub:.2f} {curr}</td></tr>
<tr><td>{tax_label}</td><td>—</td><td style="text-align:right">{sym}{tax:.2f} {curr}</td></tr>
<tr><td><strong>Total</strong></td><td></td><td style="text-align:right"><strong>{sym}{tot:.2f} {curr}</strong></td></tr>
</table></body></html>"""
        resp = make_response(html_doc, 200)
        resp.headers["Content-Type"] = "text/html; charset=utf-8"
        return resp

    return _inner()


@billing_bp.route("/webhook", methods=["POST"])
def webhook():
    payload = request.data
    sig_header = request.headers.get("Stripe-Signature", "")
    endpoint_secret = _clean_env("STRIPE_WEBHOOK_SECRET", "")

    if not endpoint_secret:
        return jsonify({"status": "ignored - no webhook secret"}), 200

    try:
        event = stripe.Webhook.construct_event(payload, sig_header, endpoint_secret)
    except ValueError:
        return "Invalid payload", 400
    except stripe.error.SignatureVerificationError:
        return "Invalid signature", 400

    get_db, _, db_query = _get_api_helpers()
    db = get_db()

    stripe_event_id = str(event.get("id") or "").strip()
    if _record_idem(db, db_query, "stripe_webhook", "/v1/billing/webhook", stripe_event_id):
        return jsonify({"status": "duplicate_ignored", "event_id": stripe_event_id}), 200

    ev_type = str(event.get("type") or "")
    obj = (event.get("data") or {}).get("object") or {}

    if ev_type == "checkout.session.completed":
        customer_id = obj.get("customer")
        tenant_id = obj.get("client_reference_id") or (obj.get("metadata") or {}).get("tenant_id")
        plan = normalize_plan((obj.get("metadata") or {}).get("plan", "starter_pro")) or "starter_pro"
        if tenant_id and customer_id:
            db_query(
                db,
                "UPDATE api_keys SET stripe_customer_id=?, subscription_tier=?, device_limit=?, subscription_status='active', dunning_stage=0, past_due_since=NULL, dunning_grace_until=NULL, quota_last_warned_pct=0 WHERE id=?",
                (customer_id, plan, plan_device_limit(plan), tenant_id),
                commit=True,
            )
            amt = int(obj.get("amount_total") or PLAN_CATALOG[plan]["usd_cents"])
            _record_invoice(db, db_query, tenant_id, "stripe", str(obj.get("id") or stripe_event_id), plan, str(obj.get("currency") or "usd"), amt)

    elif ev_type == "invoice.paid":
        customer_id = obj.get("customer")
        row = _row_dict(db_query(db, "SELECT id, subscription_tier FROM api_keys WHERE stripe_customer_id=?", (customer_id,), fetchone=True)) if customer_id else {}
        tenant_id = str(row.get("id") or "")
        if tenant_id:
            plan = normalize_plan(row.get("subscription_tier") or "starter_pro") or "starter_pro"
            db_query(
                db,
                "UPDATE api_keys SET subscription_status='active', dunning_stage=0, past_due_since=NULL, dunning_grace_until=NULL WHERE id=?",
                (tenant_id,),
                commit=True,
            )
            amt = int(obj.get("amount_paid") or PLAN_CATALOG[plan]["usd_cents"])
            _record_invoice(db, db_query, tenant_id, "stripe", str(obj.get("id") or stripe_event_id), plan, str(obj.get("currency") or "usd"), amt)

    elif ev_type == "invoice.payment_failed":
        customer_id = obj.get("customer")
        row = _row_dict(db_query(db, "SELECT id FROM api_keys WHERE stripe_customer_id=?", (customer_id,), fetchone=True)) if customer_id else {}
        tenant_id = str(row.get("id") or "")
        if tenant_id:
            amt = int(obj.get("amount_due") or 0)
            curr = str(obj.get("currency") or "usd").upper()
            stage, grace_until = _apply_dunning_event(db, db_query, tenant_id, amount_display=f"{curr} {amt / 100:.2f}" if amt else "")
            return jsonify({"status": "dunning_scheduled", "dunning_stage": stage, "grace_until": grace_until}), 200

    elif ev_type == "customer.subscription.updated":
        customer_id = obj.get("customer")
        status = obj.get("status")
        if customer_id and status:
            db_query(db, "UPDATE api_keys SET subscription_status=? WHERE stripe_customer_id=?", (status, customer_id), commit=True)

    elif ev_type == "customer.subscription.deleted":
        customer_id = obj.get("customer")
        if customer_id:
            db_query(
                db,
                "UPDATE api_keys SET subscription_tier='free', subscription_status='canceled', device_limit=10, dunning_stage=0, past_due_since=NULL, dunning_grace_until=NULL WHERE stripe_customer_id=?",
                (customer_id,),
                commit=True,
            )

    return jsonify({"status": "success"}), 200


@billing_bp.route("/razorpay/webhook", methods=["POST"])
def razorpay_webhook():
    payload = request.data or b""
    sig_header = request.headers.get("X-Razorpay-Signature", "")
    endpoint_secret = _clean_env("RAZORPAY_WEBHOOK_SECRET", "")

    if not endpoint_secret:
        return jsonify({"status": "ignored - no webhook secret"}), 200
    if not verify_razorpay_signature(payload, sig_header, endpoint_secret):
        return jsonify({"error": "Invalid Razorpay webhook signature", "code": "INVALID_WEBHOOK_SIGNATURE"}), 401

    try:
        event = json.loads(payload.decode("utf-8"))
    except Exception:
        return jsonify({"error": "Invalid JSON payload"}), 400

    event_id = (request.headers.get("X-Razorpay-Event-Id") or hashlib.sha256(payload).hexdigest()[:32]).strip()
    get_db, _, db_query = _get_api_helpers()
    db = get_db()
    if _record_idem(db, db_query, "razorpay_webhook", "/v1/billing/razorpay/webhook", event_id):
        return jsonify({"status": "duplicate_ignored", "event_id": event_id}), 200

    ev_type = str(event.get("event") or "").strip()
    entity = (
        ((event.get("payload") or {}).get("subscription") or {}).get("entity")
        or ((event.get("payload") or {}).get("payment") or {}).get("entity")
        or {}
    )
    notes = entity.get("notes") or {}
    tenant_id = str(notes.get("tenant_id") or "").strip()
    if not tenant_id and entity.get("id"):
        r_row = _row_dict(db_query(db, "SELECT id FROM api_keys WHERE razorpay_subscription_id=?", (str(entity["id"]),), fetchone=True))
        tenant_id = str(r_row.get("id") or "")
    plan = normalize_plan(notes.get("plan") or "starter_pro") or "starter_pro"

    if ev_type in ("subscription.activated", "subscription.charged", "payment.captured") and tenant_id:
        db_query(
            db,
            "UPDATE api_keys SET subscription_tier=?, device_limit=?, subscription_status='active', dunning_stage=0, past_due_since=NULL, dunning_grace_until=NULL, quota_last_warned_pct=0 WHERE id=?",
            (plan, plan_device_limit(plan), tenant_id),
            commit=True,
        )
        amt = int(entity.get("amount") or PLAN_CATALOG[plan]["inr_paise"])
        _record_invoice(db, db_query, tenant_id, "razorpay", str(entity.get("id") or event_id), plan, "INR", amt)
    elif ev_type in ("payment.failed", "subscription.pending") and tenant_id:
        amt = int(entity.get("amount") or 0)
        stage, grace_until = _apply_dunning_event(db, db_query, tenant_id, amount_display=f"INR {amt / 100:.2f}" if amt else "")
        return jsonify({"status": "dunning_scheduled", "event": ev_type, "dunning_stage": stage, "grace_until": grace_until}), 200
    elif ev_type in ("subscription.cancelled", "subscription.halted") and tenant_id:
        db_query(
            db,
            "UPDATE api_keys SET subscription_tier='free', subscription_status='canceled', device_limit=10, dunning_stage=0, past_due_since=NULL, dunning_grace_until=NULL WHERE id=?",
            (tenant_id,),
            commit=True,
        )

    return jsonify({"status": "success", "event": ev_type, "event_id": event_id}), 200


@billing_bp.route("/status", methods=["GET"])
def billing_status():
    from flask import g
    get_db, require_auth, db_query = _get_api_helpers()

    @require_auth
    def _inner():
        db = get_db()
        user = _row_dict(
            db_query(
                db,
                """SELECT subscription_tier, subscription_status, device_limit, stripe_customer_id,
                          razorpay_subscription_id, dunning_stage, dunning_grace_until, quota_grace_until,
                          billing_legal_name, billing_gstin, billing_country
                   FROM api_keys WHERE id = ?""",
                (g.tenant_id,),
                fetchone=True,
            )
        )
        tier = normalize_plan(user.get("subscription_tier") or "free") or "free"
        status = str(user.get("subscription_status") or "active")
        limit = int(user.get("device_limit") or plan_device_limit(tier))
        usage = _get_tenant_usage_snapshot(db, db_query, g.tenant_id, tier)
        util_pct = int(round((usage["active_devices"] * 100.0) / max(1, limit)))
        q_grace = str(user.get("quota_grace_until") or "")
        q_dt = _parse_iso_dt(q_grace)
        if util_pct >= 100:
            warning_level = "exceeded" if (q_dt and datetime.now(timezone.utc) > q_dt) else "grace_100"
        elif util_pct >= 80:
            warning_level = "warn_80"
        else:
            warning_level = "ok"

        email_mod = _get_email_module()
        return jsonify({
            "tier": tier,
            "subscription_status": status,
            "device_limit": limit,
            "device_count": usage["active_devices"],
            "device_utilization_pct": util_pct,
            "usage": usage,
            "quota_warning_level": warning_level,
            "quota_grace_until": q_grace or None,
            "dunning_stage": int(user.get("dunning_stage") or 0),
            "dunning_grace_until": user.get("dunning_grace_until") or None,
            "billing_profile": {
                "legal_name": user.get("billing_legal_name") or "",
                "gstin": user.get("billing_gstin") or "",
                "country": user.get("billing_country") or "US",
            },
            "has_customer": bool(user.get("stripe_customer_id")),
            "has_razorpay_subscription": bool(user.get("razorpay_subscription_id")),
            "gst_registered": _is_gst_registered(),
            "stripe_configured": _stripe_configured(),
            "razorpay_configured": _razorpay_configured(),
            "email_provider": email_mod.get_email_provider() if email_mod else "unconfigured",
            "storage_rate_usd_per_gb": STORAGE_OVERAGE_USD_PER_GB,
            "plans": list(PLAN_CATALOG.values()),
        })

    return _inner()
