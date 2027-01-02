"""Dedicated transactional email service supporting Resend, Postmark, and AWS SES.

Includes circuit-breaker protection, bounded timeouts, HMAC-signed RFC 8058 one-click
unsubscribe headers, and structured templates for auth, quota warnings, dunning,
GST/tax invoices, and drift/rollback alerts.
"""

import hashlib
import hmac
import html as _html
import json
import os
import re
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import quote

import resend
from validators import clean_env as _clean_env

resend.api_key = os.environ.get("RESEND_API_KEY", "")
HMAC_SECRET = (resend.api_key or os.environ.get("SESSION_SECRET") or "dev_secret_key").encode("utf-8")


def get_email_provider() -> str:
    """Resolve active transactional email provider: resend, postmark, ses, smtp, or unconfigured."""
    explicit = _clean_env("EMAIL_PROVIDER").lower()
    if explicit in ("resend", "postmark", "ses", "smtp"):
        return explicit
    if _clean_env("RESEND_API_KEY") or resend.api_key:
        return "resend"
    if _clean_env("POSTMARK_SERVER_TOKEN"):
        return "postmark"
    if _clean_env("AWS_SES_REGION") or _clean_env("SES_ENABLED", "").lower() in ("1", "true", "yes"):
        return "ses"
    if all(_clean_env(k) for k in ("SMTP_SERVER", "SMTP_USERNAME", "SMTP_PASSWORD")):
        return "smtp"
    return "unconfigured"


def _unsubscribe_secret() -> bytes:
    raw = (
        _clean_env("UNSUBSCRIBE_SECRET")
        or _clean_env("SESSION_SECRET")
        or _clean_env("RESEND_API_KEY")
        or resend.api_key
        or "dev_secret_key"
    )
    return raw.encode("utf-8")


def _get_email_breaker():
    try:
        from resilience import get_breaker
        return get_breaker("email", failure_threshold=3, reset_timeout_s=60.0)
    except Exception:
        return None


def _send_resend_with_breaker(params: dict):
    """Send email via Resend guarded by an upstream circuit breaker and bounded timeout."""
    breaker = _get_email_breaker()

    def _call():
        resend.api_key = _clean_env("RESEND_API_KEY") or resend.api_key
        if hasattr(resend, "http_client") and hasattr(resend.http_client, "RequestsClient"):
            try:
                resend.default_http_client = resend.http_client.RequestsClient(timeout=8)
            except Exception:
                pass
        return resend.Emails.send(params)

    if breaker is not None:
        return breaker.call(_call)
    return _call()


def _send_postmark_with_breaker(
    to_email: str,
    from_email: str,
    subject: str,
    html_body: str,
    text_body: str = "",
    headers: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    token = _clean_env("POSTMARK_SERVER_TOKEN")
    if not token:
        raise RuntimeError("POSTMARK_SERVER_TOKEN is not configured")
    payload: Dict[str, Any] = {
        "From": from_email,
        "To": to_email,
        "Subject": subject,
        "HtmlBody": html_body,
        "TextBody": text_body or subject,
        "MessageStream": _clean_env("POSTMARK_MESSAGE_STREAM", "outbound") or "outbound",
    }
    if headers:
        payload["Headers"] = [{"Name": k, "Value": v} for k, v in headers.items()]

    breaker = _get_email_breaker()

    def _call():
        req = urllib.request.Request(
            "https://api.postmarkapp.com/email",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "X-Postmark-Server-Token": token,
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            return json.loads(resp.read().decode("utf-8"))

    return breaker.call(_call) if breaker is not None else _call()


def _send_ses_with_breaker(
    to_email: str,
    from_email: str,
    subject: str,
    html_body: str,
    text_body: str = "",
) -> Dict[str, Any]:
    try:
        import boto3  # type: ignore
    except ImportError as exc:
        raise RuntimeError("AWS SES requires boto3 to be installed") from exc
    region = _clean_env("AWS_SES_REGION") or _clean_env("AWS_REGION") or "us-east-1"
    breaker = _get_email_breaker()

    def _call():
        ses = boto3.client("ses", region_name=region)
        return ses.send_email(
            Source=from_email,
            Destination={"ToAddresses": [to_email]},
            Message={
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {
                    "Html": {"Data": html_body, "Charset": "UTF-8"},
                    "Text": {"Data": text_body or subject, "Charset": "UTF-8"},
                },
            },
        )

    return breaker.call(_call) if breaker is not None else _call()


def _send_smtp_with_breaker(
    to_email: str,
    from_email: str,
    subject: str,
    html_body: str,
    text_body: str = "",
    headers: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    import smtplib
    import socket
    from email.mime.multipart import MIMEMultipart
    from email.mime.text import MIMEText

    smtp_server = _clean_env("SMTP_SERVER")
    try:
        smtp_port = int(_clean_env("SMTP_PORT", "587") or "587")
    except ValueError:
        smtp_port = 587
    smtp_user = _clean_env("SMTP_USERNAME")
    smtp_pass = _clean_env("SMTP_PASSWORD")
    if not all((smtp_server, smtp_user, smtp_pass)):
        raise RuntimeError("SMTP credentials are not configured")

    msg = MIMEMultipart("alternative")
    msg["From"] = from_email
    msg["To"] = to_email
    msg["Subject"] = subject
    if headers:
        for k, v in headers.items():
            msg[k] = v
    msg.attach(MIMEText(text_body or subject, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    breaker = _get_email_breaker()

    def _call():
        old_getaddrinfo = socket.getaddrinfo

        def _ipv4_only(*args, **kwargs):
            responses = old_getaddrinfo(*args, **kwargs)
            v4 = [r for r in responses if r[0] == socket.AF_INET]
            return v4 or responses

        socket.getaddrinfo = _ipv4_only
        try:
            try:
                server = smtplib.SMTP(smtp_server, smtp_port, timeout=10)
                server.starttls()
                server.login(smtp_user, smtp_pass)
            except Exception:
                server = smtplib.SMTP_SSL(smtp_server, 465, timeout=10)
                server.login(smtp_user, smtp_pass)
            server.send_message(msg)
            server.quit()
            return {"status": "sent", "provider": "smtp"}
        finally:
            socket.getaddrinfo = old_getaddrinfo

    return breaker.call(_call) if breaker is not None else _call()


def generate_approval_token(email: str) -> str:
    return hmac.new(HMAC_SECRET, email.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_approval_token(email: str, token: str) -> bool:
    expected = generate_approval_token(email)
    return hmac.compare_digest(expected, token)


def generate_unsubscribe_token(tenant_id: str, category: str) -> str:
    msg = f"mlops-unsub-v1:{tenant_id}:{category}".encode("utf-8")
    return hmac.new(_unsubscribe_secret(), msg, hashlib.sha256).hexdigest()


def verify_unsubscribe_token(tenant_id: str, category: str, token: str) -> bool:
    if not tenant_id or not category or not token:
        return False
    expected = generate_unsubscribe_token(tenant_id, category)
    return hmac.compare_digest(expected, token.strip().lower())


def build_unsubscribe_url(tenant_id: str, category: str = "marketing_email") -> str:
    tok = generate_unsubscribe_token(tenant_id, category)
    return f"https://mlopsde.me/v1/notifications/unsubscribe?tenant_id={quote(tenant_id)}&category={quote(category)}&token={tok}"


def send_transactional_email(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str = "",
    *,
    from_email: Optional[str] = None,
    unsubscribe_url: str = "",
    category: str = "transactional",
) -> bool:
    """Dispatch email via configured provider (Resend / Postmark / AWS SES) with RFC 8058 unsubscribe headers."""
    if not to_email or "@" not in to_email:
        return False
    provider = get_email_provider()
    if provider == "unconfigured":
        print(f"[EMAIL SKIPPED:{category}] {subject} -> {to_email} (no transactional email provider configured)")
        return False

    sender = from_email or _clean_env("SMTP_FROM_EMAIL") or "mlopsde.me <hello@mlopsde.me>"
    headers: Dict[str, str] = {}
    if unsubscribe_url:
        headers["List-Unsubscribe"] = f"<{unsubscribe_url}>"
        headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"

    try:
        if provider == "resend":
            params: Dict[str, Any] = {
                "from": sender,
                "to": [to_email],
                "subject": subject,
                "html": html_body,
            }
            if text_body:
                params["text"] = text_body
            if headers:
                params["headers"] = headers
            _send_resend_with_breaker(params)
            return True
        if provider == "postmark":
            _send_postmark_with_breaker(to_email, sender, subject, html_body, text_body=text_body, headers=headers)
            return True
        if provider == "ses":
            _send_ses_with_breaker(to_email, sender, subject, html_body, text_body=text_body)
            return True
        if provider == "smtp":
            _send_smtp_with_breaker(to_email, sender, subject, html_body, text_body=text_body, headers=headers)
            return True
    except Exception as exc:
        safe_err = re.sub(r"\b\d{6}\b", "[REDACTED]", str(exc)) if category == "auth_otp" else str(exc)
        safe_subj = re.sub(r"\b\d{6}\b", "[REDACTED]", subject) if category == "auth_otp" else subject
        print(f"[EMAIL FAILED:{provider}:{category}] {safe_subj} -> {to_email}: {safe_err}")
    return False


def send_quota_warning_email(
    to_email: str,
    tenant_id: str,
    resource: str,
    used: float,
    limit: float,
    pct: int,
    grace_until: str = "",
) -> bool:
    safe_res = _html.escape(resource)
    grace_note = (
        f"<p><strong>7-Day Grace Window Active:</strong> Live devices continue operating uninterrupted until <strong>{_html.escape(grace_until)} UTC</strong>.</p>"
        if grace_until
        else "<p>Upgrade early to avoid hitting enrollment limits once you reach 100%.</p>"
    )
    subject = f"mlopsde.me Quota Warning: {pct}% of {resource} used"
    html_body = (
        f"<div style='font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:8px;'>"
        f"<h2 style='margin:0 0 12px;color:#111214;'>Usage Alert ({pct}% reached)</h2>"
        f"<p>Your workspace has reached <strong>{used:g} / {limit:g}</strong> of your <strong>{safe_res}</strong> allocation.</p>"
        f"{grace_note}"
        f"<p><a href='https://mlopsde.me/pricing' style='background:#FF5A1F;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;'>Review Plans &amp; Upgrade</a></p>"
        f"</div>"
    )
    text_body = f"Workspace {safe_res} usage: {used:g}/{limit:g} ({pct}%). Grace until: {grace_until or 'N/A'}. Upgrade: https://mlopsde.me/pricing"
    return send_transactional_email(
        to_email,
        subject,
        html_body,
        text_body,
        category="billing_email",
        unsubscribe_url=build_unsubscribe_url(tenant_id, "billing_email"),
    )


def send_dunning_email(
    to_email: str,
    tenant_id: str,
    attempt: int,
    grace_until: str,
    amount_display: str = "",
) -> bool:
    subject = f"Action Required: Payment failed (Retry reminder #{attempt}) — mlopsde.me"
    amt = f" for <strong>{_html.escape(amount_display)}</strong>" if amount_display else ""
    html_body = (
        f"<div style='font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #fca5a5;border-radius:8px;'>"
        f"<h2 style='margin:0 0 12px;color:#A8200D;'>Payment Retry Reminder (#{attempt})</h2>"
        f"<p>Your latest subscription payment{amt} could not be processed.</p>"
        f"<p>Your edge fleet remains active during the recovery grace window until <strong>{_html.escape(grace_until)} UTC</strong>. "
        f"Please update your payment method to avoid downgrade to the Free tier (10 devices).</p>"
        f"<p><a href='https://mlopsde.me/dashboard' style='background:#111214;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;'>Open Billing Portal</a></p>"
        f"</div>"
    )
    text_body = f"Payment failed (reminder #{attempt}). Update payment before {grace_until} UTC at https://mlopsde.me/dashboard to prevent downgrade."
    return send_transactional_email(
        to_email,
        subject,
        html_body,
        text_body,
        category="billing_email",
        unsubscribe_url=build_unsubscribe_url(tenant_id, "billing_email"),
    )


def send_invoice_email(to_email: str, tenant_id: str, invoice_number: str, total_display: str, tax_note: str = "") -> bool:
    subject = f"mlopsde.me Invoice {invoice_number} — {total_display}"
    html_body = (
        f"<div style='font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:8px;'>"
        f"<h2 style='margin:0 0 12px;color:#111214;'>Payment Received — Invoice {_html.escape(invoice_number)}</h2>"
        f"<p>Total paid: <strong>{_html.escape(total_display)}</strong></p>"
        f"<p style='color:#52565F;font-size:13px;'>{_html.escape(tax_note)}</p>"
        f"<p><a href='https://mlopsde.me/v1/billing/invoices/{quote(invoice_number)}?format=html' style='color:#FF5A1F;font-weight:600;'>Download Tax Invoice →</a></p>"
        f"</div>"
    )
    return send_transactional_email(
        to_email,
        subject,
        html_body,
        f"Invoice {invoice_number} paid ({total_display}). {tax_note}",
        category="billing_email",
    )


def send_otp_email(
    to_email: str,
    code: str,
    *,
    purpose: str = "login",
    expires_minutes: int = 10,
) -> bool:
    """Send a branded transactional 6-digit OTP email for login, verification, reset, or email change."""
    labels = {
        "login": ("Sign-in verification code", "Use this one-time code to sign in to your mlopsde.me workspace."),
        "verify_email": ("Verify your email address", "Confirm ownership of this email address for your mlopsde.me workspace."),
        "password_reset": ("Password reset code", "Enter this code to set a new password for your mlopsde.me account. Active sessions will be signed out."),
        "change_email": ("Confirm your new email address", "Enter this code to verify ownership of your new mlopsde.me workspace email."),
        "mfa_stepup": ("Security verification code", "Enter this code to confirm a sensitive account security change."),
    }
    heading, intro = labels.get(purpose, labels["login"])
    safe_code = _html.escape(str(code))
    safe_heading = _html.escape(heading)
    safe_intro = _html.escape(intro)
    mins = max(1, int(expires_minutes or 10))
    subject = f"mlopsde.me — {heading}"
    html_body = (
        "<div style='font-family:Inter,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:28px 24px;"
        "border:1px solid #E2E8F0;border-radius:12px;background:#FFFFFF;color:#0F172A;'>"
        "<div style='font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#D93D16;margin-bottom:10px;'>"
        "mlopsde.me Security</div>"
        f"<h2 style='margin:0 0 10px;font-size:22px;line-height:1.25;color:#0F172A;'>{safe_heading}</h2>"
        f"<p style='margin:0 0 18px;font-size:14px;line-height:1.55;color:#475569;'>{safe_intro}</p>"
        "<div style='background:#F6F7F9;border:1px solid #CBD5E1;border-radius:10px;padding:18px;text-align:center;margin:0 0 18px;'>"
        f"<span style='font-family:JetBrains Mono,ui-monospace,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#0A0D12;'>{safe_code}</span>"
        "</div>"
        f"<p style='margin:0 0 8px;font-size:13px;color:#475569;'>This code expires in <strong>{mins} minutes</strong> and can only be used once.</p>"
        "<p style='margin:0;font-size:12px;color:#64748B;'>Never share this code with anyone. If you did not request it, you can safely ignore this email.</p>"
        "</div>"
    )
    text_body = (
        f"mlopsde.me — {heading}\n\n"
        f"{intro}\n\n"
        f"Code: {code}\n"
        f"Expires in: {mins} minutes (single use)\n\n"
        "If you did not request this code, ignore this message and never share it."
    )
    return send_transactional_email(to_email, subject, html_body, text_body, category="auth_otp")


def send_alert_email(to_email: str, tenant_id: str, alert_kind: str, summary: str) -> bool:
    cat = "rollback_email" if "rollback" in alert_kind or "canary" in alert_kind else "drift_email"
    subject = f"[mlopsde.me Alert] {alert_kind}"
    html_body = (
        f"<div style='font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:8px;'>"
        f"<h2 style='margin:0 0 10px;color:#111214;'>{_html.escape(alert_kind)}</h2>"
        f"<p>{_html.escape(summary)}</p>"
        f"<p><a href='https://mlopsde.me/dashboard' style='color:#FF5A1F;'>Open Fleet Console →</a></p>"
        f"</div>"
    )
    return send_transactional_email(
        to_email,
        subject,
        html_body,
        summary,
        category=cat,
        unsubscribe_url=build_unsubscribe_url(tenant_id, cat),
    )


def send_waitlist_confirmation(email: str, name: str, position: int):
    if not (os.environ.get("RESEND_API_KEY") or resend.api_key) and get_email_provider() == "unconfigured":
        print(f"Skipping email to {email} - RESEND_API_KEY not set")
        return

    try:
        template_path = Path(__file__).parent.parent.parent / "email" / "waitlist-confirmation.html"
        if template_path.exists():
            template = template_path.read_text(encoding="utf-8")
        else:
            template = "Hi {{NAME}}, you're #{{POSITION}} on the waitlist!"

        html = template.replace("{{POSITION}}", f"{position}").replace("{{NAME}}", _html.escape(name or "there"))

        params = {
            "from": "Raghunathareddy GR <hello@mlopsde.me>",
            "to": [email],
            "subject": f"You're #{position} on the mlopsde.me waitlist",
            "html": html,
        }
        return _send_resend_with_breaker(params)
    except Exception as e:
        print(f"Failed to send email to {email}: {e}")


def send_admin_approval_email(email: str, name: str, source: str, admin_email: str = "hello@mlopsde.me"):
    token = generate_approval_token(email)
    base_url = "https://mlopsde.me"
    approve_url = f"{base_url}/v1/admin/approve?email={quote(email)}&token={token}"

    html = f"""
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
        <h2 style="color: #333;">New Dashboard Access Request</h2>
        <p><strong>Name:</strong> {_html.escape(name)}</p>
        <p><strong>Email:</strong> {_html.escape(email)}</p>
        <p><strong>Company/Source:</strong> {_html.escape(source or 'N/A')}</p>
        <div style="margin-top: 30px;">
            <a href="{approve_url}" style="background-color: #5B8AF0; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Approve & Grant API Key</a>
        </div>
        <p style="margin-top: 20px; font-size: 12px; color: #888;">If you do not want to approve this request, simply ignore this email.</p>
    </div>
    """

    if not (os.environ.get("RESEND_API_KEY") or resend.api_key):
        print(f"Skipping approval email dispatch for {email} - RESEND_API_KEY not set")
        return

    try:
        params = {
            "from": "mlopsde.me Admin <hello@mlopsde.me>",
            "to": [admin_email],
            "subject": f"Access Request: {name} ({email})",
            "html": html,
        }
        return _send_resend_with_breaker(params)
    except Exception as e:
        print(f"Failed to send admin approval email for {email}: {e}")


def send_approval_success_email(email: str, name: str, new_api_key: str):
    dashboard_url = "https://mlopsde.me/dashboard"

    html = f"""
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
        <h2 style="color: #333;">You're Approved!</h2>
        <p>Hi {_html.escape(name or 'there')},</p>
        <p>Your request to access the mlopsde.me dashboard has been approved by our admin team.</p>
        <div style="background-color: #f5f7fa; padding: 15px; border-radius: 6px; margin: 20px 0; border: 1px solid #e1e4e8;">
            <p style="margin: 0 0 10px 0; font-size: 14px; color: #555;">Your Admin API Key:</p>
            <code style="font-size: 18px; font-weight: bold; color: #1a202c; word-break: break-all;">{_html.escape(new_api_key)}</code>
        </div>
        <p>You can use this key to log into the dashboard:</p>
        <a href="{dashboard_url}" style="background-color: #10D9A0; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Go to Dashboard</a>
        <p style="margin-top: 30px; font-size: 12px; color: #888;">Keep this key secure and do not share it.</p>
    </div>
    """

    if not (os.environ.get("RESEND_API_KEY") or resend.api_key):
        print(f"Skipping approval success email dispatch for {email} - RESEND_API_KEY not set")
        return

    try:
        params = {
            "from": "mlopsde.me Team <hello@mlopsde.me>",
            "to": [email],
            "subject": "Your mlopsde.me Dashboard Access is Approved!",
            "html": html,
        }
        return _send_resend_with_breaker(params)
    except Exception as e:
        print(f"Failed to send success email to {email}: {e}")
