import hashlib
import hmac
import json
import os
import stripe
from flask import Blueprint, request, jsonify, redirect
# from api import get_db, require_auth (Imported inside functions to avoid circular import)

def _clean_env(key: str, default: str = "") -> str:
    val = (os.environ.get(key) or default).strip()
    if len(val) >= 2 and ((val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'"))):
        val = val[1:-1].strip()
    return val


billing_bp = Blueprint('billing', __name__)

stripe.api_key = _clean_env("STRIPE_SECRET_KEY", "sk_test_mock") or "sk_test_mock"
stripe.max_network_retries = 1
try:
    _stripe_timeout = max(2.0, min(20.0, float(_clean_env("STRIPE_TIMEOUT_S", "10"))))
    if hasattr(stripe, "http_client") and hasattr(stripe.http_client, "RequestsClient"):
        stripe.default_http_client = stripe.http_client.RequestsClient(timeout=_stripe_timeout)
except Exception:
    pass
FRONTEND_URL = _clean_env("FRONTEND_URL", "https://mlopsde.me") or "https://mlopsde.me"


def _get_stripe_breaker():
    try:
        from resilience import CircuitOpenError, get_breaker
        return get_breaker("stripe", failure_threshold=3, reset_timeout_s=30.0), CircuitOpenError
    except Exception:
        return None, RuntimeError

def _get_api_helpers():
    import sys
    for mod_name in ("index", "api", "sdk.server.api", "__main__"):
        mod = sys.modules.get(mod_name)
        if mod is not None and all(hasattr(mod, k) for k in ("get_db", "require_auth", "db_query")):
            return mod.get_db, mod.require_auth, mod.db_query
    try:
        from index import get_db, require_auth, db_query
    except ImportError:
        from api import get_db, require_auth, db_query
    return get_db, require_auth, db_query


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
        plan = str(data.get("plan", "starter_pro")).strip().lower()

        if stripe.api_key == "sk_test_mock":
            # Record non-blocking workspace upgrade request when Stripe keys are not attached
            try:
                import uuid
                db_query(
                    db,
                    "INSERT INTO audit_log (id, owner_id, event_type, device_id, status, msg) VALUES (?, ?, 'billing_upgrade_request', 'workspace', 'pending', ?)",
                    (f"ev_{uuid.uuid4().hex[:12]}", tenant_id, f"Plan upgrade requested: {plan} by {user.get('name')}"),
                    commit=True,
                )
            except Exception:
                pass
            return jsonify({
                "status": "request_logged",
                "plan": plan,
                "stripe_configured": False,
                "message": f"Upgrade request for '{plan.upper()}' logged for {user.get('name')}. Contact hello@mlopsde.me or configure STRIPE_SECRET_KEY to enable automated card checkout.",
            }), 200

        try:
            prices = {
                "pro": _clean_env("STRIPE_PRICE_STARTER_PRO", "price_starter_pro_monthly"),
                "starter_pro": _clean_env("STRIPE_PRICE_STARTER_PRO", "price_starter_pro_monthly"),
                "growth": _clean_env("STRIPE_PRICE_GROWTH", "price_growth_monthly"),
                "team": _clean_env("STRIPE_PRICE_TEAM", "price_team_monthly"),
                "enterprise": _clean_env("STRIPE_PRICE_ENTERPRISE", "price_enterprise_monthly"),
                "delta_cdn": _clean_env("STRIPE_PRICE_DELTA_CDN", "price_delta_cdn_gb"),
                "audit_retention": _clean_env("STRIPE_PRICE_AUDIT_RETENTION", "price_audit_retention_1yr"),
            }
            price_id = prices.get(plan)
            if not price_id:
                return jsonify({"error": "Invalid plan selected"}), 400

            session_params = {
                "payment_method_types": ["card"],
                "line_items": [{"price": price_id, "quantity": 1}],
                "mode": "subscription",
                "success_url": f"{FRONTEND_URL}/dashboard?billing=success&session_id={{CHECKOUT_SESSION_ID}}",
                "cancel_url": f"{FRONTEND_URL}/dashboard?billing=canceled",
                "client_reference_id": user["id"],
                "metadata": {"plan": plan},
                "subscription_data": {"trial_period_days": 14},
            }

            if user.get("stripe_customer_id"):
                session_params["customer"] = user["stripe_customer_id"]
            else:
                session_params["customer_email"] = user["name"]

            breaker, CircuitOpenError = _get_stripe_breaker()
            if breaker is not None:
                checkout_session = breaker.call(lambda: stripe.checkout.Session.create(**session_params))
            else:
                checkout_session = stripe.checkout.Session.create(**session_params)
            return jsonify({"url": checkout_session.url})
        except Exception as e:
            if type(e).__name__ == "CircuitOpenError":
                return jsonify({"error": "Billing provider temporarily unavailable. Please retry shortly.", "code": "UPSTREAM_UNAVAILABLE"}), 503
            print(f"[Billing] Checkout creation error: {e}")
            return jsonify({"error": "Unable to initiate Stripe checkout session"}), 500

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
        user = db_query(db, "SELECT stripe_customer_id FROM api_keys WHERE id = ?", (tenant_id,), fetchone=True)
        if not user or not user.get("stripe_customer_id"):
            return jsonify({"error": "No active billing profile found. Please subscribe first."}), 400
        if stripe.api_key == "sk_test_mock":
            return jsonify({"error": "Stripe billing portal is not enabled in this environment."}), 503
        try:
            breaker, CircuitOpenError = _get_stripe_breaker()
            if breaker is not None:
                portalSession = breaker.call(lambda: stripe.billing_portal.Session.create(
                    customer=user["stripe_customer_id"],
                    return_url=f"{FRONTEND_URL}/dashboard",
                ))
            else:
                portalSession = stripe.billing_portal.Session.create(
                    customer=user["stripe_customer_id"],
                    return_url=f"{FRONTEND_URL}/dashboard",
                )
            return jsonify({"url": portalSession.url})
        except Exception as e:
            if type(e).__name__ == "CircuitOpenError":
                return jsonify({"error": "Billing provider temporarily unavailable. Please retry shortly.", "code": "UPSTREAM_UNAVAILABLE"}), 503
            print(f"[Billing] Portal creation error: {e}")
            return jsonify({"error": "Unable to open Stripe billing portal"}), 500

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
    except ValueError as e:
        return "Invalid payload", 400
    except stripe.error.SignatureVerificationError as e:
        return "Invalid signature", 400

    get_db, _, db_query = _get_api_helpers()
    db = get_db()

    # Deduplicate Stripe webhook deliveries using idempotency_keys table
    stripe_event_id = str(event.get("id") or "").strip()
    if stripe_event_id:
        try:
            existing = db_query(
                db,
                "SELECT idem_key FROM idempotency_keys WHERE tenant_id=? AND path=? AND idem_key=?",
                ("stripe_webhook", "/v1/billing/webhook", stripe_event_id),
                fetchone=True,
            )
            if existing:
                return jsonify({"status": "duplicate_ignored", "event_id": stripe_event_id}), 200
            db_query(
                db,
                "INSERT INTO idempotency_keys (tenant_id, path, idem_key, method, status_code, response_body) VALUES (?, ?, ?, 'POST', 200, ?)",
                ("stripe_webhook", "/v1/billing/webhook", stripe_event_id, '{"status":"success"}'),
                commit=True,
            )
        except Exception as e:
            if "unique" in str(e).lower() or "duplicate" in str(e).lower():
                return jsonify({"status": "duplicate_ignored", "event_id": stripe_event_id}), 200

    if event['type'] == 'checkout.session.completed':
        session = event['data']['object']
        customer_id = session.get('customer')
        client_reference_id = session.get('client_reference_id')
        plan = (session.get('metadata') or {}).get('plan', 'starter_pro')
        limits = {"pro": 25, "starter_pro": 25, "growth": 50, "team": 500, "enterprise": 500}
        dev_limit = limits.get(plan, 25)
        if client_reference_id and customer_id:
            db_query(
                db,
                "UPDATE api_keys SET stripe_customer_id=?, subscription_tier=?, device_limit=?, subscription_status='active' WHERE id=?",
                (customer_id, plan, dev_limit, client_reference_id),
                commit=True,
            )
            
    elif event['type'] == 'customer.subscription.updated':
        subscription = event['data']['object']
        customer_id = subscription.get('customer')
        status = subscription.get('status')
        
        if customer_id:
            db_query(
                db,
                "UPDATE api_keys SET subscription_status=? WHERE stripe_customer_id=?",
                (status, customer_id),
                commit=True,
            )
            
    elif event['type'] == 'customer.subscription.deleted':
        subscription = event['data']['object']
        customer_id = subscription.get('customer')
        
        if customer_id:
            db_query(
                db,
                "UPDATE api_keys SET subscription_tier='free', subscription_status='canceled', device_limit=10 WHERE stripe_customer_id=?",
                (customer_id,),
                commit=True,
            )

    return jsonify({"status": "success"}), 200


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
    try:
        existing = db_query(
            db,
            "SELECT idem_key FROM idempotency_keys WHERE tenant_id=? AND path=? AND idem_key=?",
            ("razorpay_webhook", "/v1/billing/razorpay/webhook", event_id),
            fetchone=True,
        )
        if existing:
            return jsonify({"status": "duplicate_ignored", "event_id": event_id}), 200
        db_query(
            db,
            "INSERT INTO idempotency_keys (tenant_id, path, idem_key, method, status_code, response_body) VALUES (?, ?, ?, 'POST', 200, ?)",
            ("razorpay_webhook", "/v1/billing/razorpay/webhook", event_id, '{"status":"success"}'),
            commit=True,
        )
    except Exception as e:
        if "unique" in str(e).lower() or "duplicate" in str(e).lower():
            return jsonify({"status": "duplicate_ignored", "event_id": event_id}), 200

    ev_type = str(event.get("event") or "").strip()
    entity = (((event.get("payload") or {}).get("subscription") or {}).get("entity")
              or ((event.get("payload") or {}).get("payment") or {}).get("entity")
              or {})
    notes = entity.get("notes") or {}
    tenant_id = str(notes.get("tenant_id") or "").strip()
    plan = str(notes.get("plan") or "starter_pro").strip().lower()
    limits = {"pro": 25, "starter_pro": 25, "growth": 50, "team": 500, "enterprise": 500}

    if ev_type in ("subscription.activated", "payment.captured") and tenant_id:
        db_query(
            db,
            "UPDATE api_keys SET subscription_tier=?, device_limit=?, subscription_status='active' WHERE id=?",
            (plan, limits.get(plan, 25), tenant_id),
            commit=True,
        )
    elif ev_type in ("subscription.cancelled", "subscription.halted") and tenant_id:
        db_query(
            db,
            "UPDATE api_keys SET subscription_status='canceled' WHERE id=?",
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
        user = db_query(
            db,
            "SELECT subscription_tier, subscription_status, device_limit, stripe_customer_id FROM api_keys WHERE id = ?",
            (g.tenant_id,),
            fetchone=True,
        )
        dev_row = db_query(
            db,
            "SELECT COUNT(*) AS cnt FROM devices WHERE owner_id = ?",
            (g.tenant_id,),
            fetchone=True,
        )
        device_count = int((dev_row.get("cnt") if isinstance(dev_row, dict) else dev_row[0]) if dev_row else 0)
        tier = (user.get("subscription_tier") if isinstance(user, dict) else "starter") if user else "starter"
        status = (user.get("subscription_status") if isinstance(user, dict) else "active") if user else "active"
        limit = int((user.get("device_limit") if isinstance(user, dict) else 10) or 10) if user else 10
        return jsonify({
            "tier": tier,
            "subscription_status": status or "active",
            "device_limit": limit,
            "device_count": device_count,
            "has_customer": bool(user and user.get("stripe_customer_id")),
            "stripe_configured": bool(stripe.api_key and stripe.api_key != "sk_test_mock"),
        })

    return _inner()
