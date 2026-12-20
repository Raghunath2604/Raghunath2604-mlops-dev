"""Control-plane resilience primitives: circuit breakers, backoff jitter, and pure-stdlib AWS SigV4 presigning.

Zero heavy dependencies (no boto3) so serverless cold starts and container images stay slim.
Compatible with Cloudflare R2, AWS S3, MinIO, and GCS S3-interop endpoints.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import random
import threading
import time
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional, Tuple
from urllib.parse import quote, urlsplit


def _clean_env(key: str, default: str = "") -> str:
    val = (os.environ.get(key) or default).strip()
    if len(val) >= 2 and ((val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'"))):
        val = val[1:-1].strip()
    return val


class CircuitOpenError(RuntimeError):
    """Raised when a circuit breaker refuses a call while open."""


class CircuitBreaker:
    """Thread-safe closed / open / half-open upstream circuit breaker."""

    def __init__(self, name: str, failure_threshold: int = 3, reset_timeout_s: float = 30.0):
        self.name = name
        self.failure_threshold = max(1, int(failure_threshold))
        self.reset_timeout_s = max(1.0, float(reset_timeout_s))
        self._lock = threading.Lock()
        self._state = "closed"  # closed | open | half_open
        self._failures = 0
        self._opened_at = 0.0
        self._last_error = ""
        self._last_success_at = 0.0

    def allow(self) -> bool:
        with self._lock:
            if self._state == "closed":
                return True
            if self._state == "open":
                if (time.monotonic() - self._opened_at) >= self.reset_timeout_s:
                    self._state = "half_open"
                    return True
                return False
            # half_open: allow probe call
            return True

    def record_success(self) -> None:
        with self._lock:
            self._failures = 0
            self._state = "closed"
            self._last_error = ""
            self._last_success_at = time.time()

    def record_failure(self, err: Optional[BaseException | str] = None) -> None:
        with self._lock:
            self._failures += 1
            self._last_error = str(err)[:240] if err else ""
            if self._state == "half_open" or self._failures >= self.failure_threshold:
                self._state = "open"
                self._opened_at = time.monotonic()

    def reset(self) -> None:
        with self._lock:
            self._state = "closed"
            self._failures = 0
            self._opened_at = 0.0
            self._last_error = ""

    def call(self, fn: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
        if not self.allow():
            raise CircuitOpenError(f"Circuit breaker '{self.name}' is open")
        try:
            res = fn(*args, **kwargs)
        except Exception as exc:
            self.record_failure(exc)
            raise
        self.record_success()
        return res

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            remaining = 0.0
            if self._state == "open":
                remaining = max(0.0, round(self.reset_timeout_s - (time.monotonic() - self._opened_at), 2))
            return {
                "name": self.name,
                "state": self._state,
                "failures": self._failures,
                "failure_threshold": self.failure_threshold,
                "reset_timeout_s": self.reset_timeout_s,
                "retry_in_s": remaining,
                "last_error": self._last_error,
            }


_BREAKERS_LOCK = threading.Lock()
_BREAKERS: Dict[str, CircuitBreaker] = {}


def get_breaker(name: str, failure_threshold: int = 3, reset_timeout_s: float = 30.0) -> CircuitBreaker:
    with _BREAKERS_LOCK:
        br = _BREAKERS.get(name)
        if br is None:
            br = CircuitBreaker(name, failure_threshold=failure_threshold, reset_timeout_s=reset_timeout_s)
            _BREAKERS[name] = br
        return br


def all_breaker_snapshots() -> Dict[str, Dict[str, Any]]:
    with _BREAKERS_LOCK:
        return {k: v.snapshot() for k, v in sorted(_BREAKERS.items())}


def compute_backoff_seconds(attempts: int, base: float = 5.0, cap: float = 300.0, jitter: float = 0.15) -> float:
    """Exponential retry backoff with bounded symmetric jitter."""
    exp = max(0, int(attempts) - 1)
    delay = min(cap, base * (2 ** min(exp, 10)))
    if jitter > 0:
        delay *= 1.0 + random.uniform(-jitter, jitter)
    return max(1.0, round(delay, 2))


def _s3_config() -> Optional[Dict[str, str]]:
    bucket = _clean_env("S3_BUCKET") or _clean_env("R2_BUCKET")
    access_key = _clean_env("S3_ACCESS_KEY_ID") or _clean_env("R2_ACCESS_KEY_ID") or _clean_env("AWS_ACCESS_KEY_ID")
    secret_key = _clean_env("S3_SECRET_ACCESS_KEY") or _clean_env("R2_SECRET_ACCESS_KEY") or _clean_env("AWS_SECRET_ACCESS_KEY")
    if not (bucket and access_key and secret_key):
        return None
    region = _clean_env("S3_REGION") or _clean_env("AWS_REGION") or "auto"
    endpoint = _clean_env("S3_ENDPOINT_URL") or _clean_env("R2_ENDPOINT_URL")
    if not endpoint:
        r2_account = _clean_env("R2_ACCOUNT_ID")
        if r2_account:
            endpoint = f"https://{r2_account}.r2.cloudflarestorage.com"
        else:
            aws_reg = "us-east-1" if region == "auto" else region
            endpoint = f"https://s3.{aws_reg}.amazonaws.com"
    return {
        "bucket": bucket,
        "access_key": access_key,
        "secret_key": secret_key,
        "region": region,
        "endpoint": endpoint.rstrip("/"),
    }


def s3_configured() -> bool:
    return _s3_config() is not None


def _hmac_sha256(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _sigv4_signing_key(secret_key: str, date_stamp: str, region: str, service: str = "s3") -> bytes:
    k_date = _hmac_sha256(("AWS4" + secret_key).encode("utf-8"), date_stamp)
    k_region = _hmac_sha256(k_date, region)
    k_service = _hmac_sha256(k_region, service)
    return _hmac_sha256(k_service, "aws4_request")


def presign_s3_url(
    object_key: str,
    method: str = "PUT",
    expires_in: int = 900,
    content_type: str = "",
    sse_aes256: Optional[bool] = None,
) -> Optional[Dict[str, Any]]:
    """Generate a short-lived AWS SigV4 presigned URL (path-style for R2/MinIO/S3 compatibility).

    Set sse_aes256=True (or S3_SERVER_SIDE_ENCRYPTION=AES256) to require AES-256 SSE headers on PUT uploads.
    Returns None when S3/R2 credentials are not configured in the environment.
    """
    cfg = _s3_config()
    if not cfg:
        return None
    expires_in = max(60, min(int(expires_in), 3600))
    now = datetime.now(timezone.utc)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = now.strftime("%Y%m%d")

    parsed = urlsplit(cfg["endpoint"])
    host = parsed.netloc
    base_path = parsed.path.rstrip("/")
    clean_key = object_key.lstrip("/")
    canonical_uri = f"{base_path}/{quote(cfg['bucket'], safe='')}/{quote(clean_key, safe='/')}"

    credential_scope = f"{date_stamp}/{cfg['region']}/s3/aws4_request"
    query_params: list[Tuple[str, str]] = [
        ("X-Amz-Algorithm", "AWS4-HMAC-SHA256"),
        ("X-Amz-Credential", f"{cfg['access_key']}/{credential_scope}"),
        ("X-Amz-Date", amz_date),
        ("X-Amz-Expires", str(expires_in)),
    ]

    use_sse = (
        sse_aes256
        if sse_aes256 is not None
        else os.environ.get("S3_SERVER_SIDE_ENCRYPTION", "").strip().upper() == "AES256"
    )
    signed_headers_map = {"host": host}
    if content_type and method.upper() == "PUT":
        signed_headers_map["content-type"] = content_type
    if use_sse and method.upper() == "PUT":
        signed_headers_map["x-amz-server-side-encryption"] = "AES256"
    sorted_hdrs = sorted(signed_headers_map.items())
    signed_headers = ";".join(k for k, _ in sorted_hdrs)
    canonical_headers = "".join(f"{k}:{v}\n" for k, v in sorted_hdrs)
    query_params.append(("X-Amz-SignedHeaders", signed_headers))
    query_params.sort(key=lambda kv: kv[0])

    canonical_qs = "&".join(f"{quote(k, safe='-_.~')}={quote(v, safe='-_.~')}" for k, v in query_params)
    canonical_request = "\n".join([
        method.upper(),
        canonical_uri,
        canonical_qs,
        canonical_headers,
        signed_headers,
        "UNSIGNED-PAYLOAD",
    ])
    string_to_sign = "\n".join([
        "AWS4-HMAC-SHA256",
        amz_date,
        credential_scope,
        hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
    ])
    signing_key = _sigv4_signing_key(cfg["secret_key"], date_stamp, cfg["region"], "s3")
    signature = hmac.new(signing_key, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

    url = f"{parsed.scheme}://{host}{canonical_uri}?{canonical_qs}&X-Amz-Signature={signature}"
    headers: Dict[str, str] = {}
    if content_type and method.upper() == "PUT":
        headers["Content-Type"] = content_type
    if use_sse and method.upper() == "PUT":
        headers["x-amz-server-side-encryption"] = "AES256"
    return {
        "upload_url": url,
        "method": method.upper(),
        "bucket": cfg["bucket"],
        "object_key": clean_key,
        "expires_in": expires_in,
        "headers": headers,
        "endpoint": cfg["endpoint"],
    }
