"""HTTP layer — all API calls go through here."""
import json as _json_mod
import os
import time as _time_mod
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Dict, Optional

from .exceptions import (
    MLOpsError, AuthenticationError,
    DeploymentGateFailure, DeviceLimitExceeded,
    ModelIntegrityError, RateLimitError, NetworkError,
)

DEFAULT_BASE = "https://mlopsde.me/v1"


class _StdlibHTTPResp:
    def __init__(self, status_code: int, content: bytes, headers):
        self.status_code = status_code
        self._content = content
        self.headers = headers or {}
        self.ok = 200 <= status_code < 400

    @property
    def text(self) -> str:
        return self._content.decode("utf-8", errors="replace")

    def json(self):
        return _json_mod.loads(self.text)


def _stdlib_http(method: str, url: str, headers: Dict[str, str], body: Optional[bytes] = None, params: Optional[Dict] = None, timeout: int = 30) -> _StdlibHTTPResp:
    if params:
        qs = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
        if qs:
            url = f"{url}{'&' if '?' in url else '?'}{qs}"
    req = urllib.request.Request(url, data=body, headers=headers, method=method.upper())
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return _StdlibHTTPResp(r.status, r.read(), r.headers)
    except urllib.error.HTTPError as e:
        return _StdlibHTTPResp(e.code, e.read() if e.fp else b"", e.headers)
    except Exception as e:
        raise NetworkError(f"Cannot reach {url}: {e}") from e


def _encode_multipart(files: Dict, data: Dict):
    boundary = f"----mlops{uuid.uuid4().hex}"
    chunks = []
    for k, v in (data or {}).items():
        chunks.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8"))
    for k, fval in (files or {}).items():
        if isinstance(fval, tuple):
            fname = fval[0]
            fobj = fval[1]
            ctype = fval[2] if len(fval) > 2 else "application/octet-stream"
        else:
            fname = "artifact.bin"
            fobj = fval
            ctype = "application/octet-stream"
        raw = fobj.read() if hasattr(fobj, "read") else fobj
        if isinstance(raw, str):
            raw = raw.encode("utf-8")
        chunks.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"; filename=\"{fname}\"\r\nContent-Type: {ctype}\r\n\r\n".encode("utf-8"))
        chunks.append(raw)
        chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


class HTTPClient:
    """
    Thin wrapper around requests.
    Raises typed exceptions for every HTTP error.
    """

    def __init__(
        self,
        api_key:  str,
        base_url: str = DEFAULT_BASE,
        timeout:  int = 30,
    ):
        self.api_key  = api_key
        self.base_url = base_url.rstrip("/")
        self.timeout  = timeout
        self._req_session = None

    def _headers(self, extra: Optional[Dict] = None) -> Dict[str, str]:
        h = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type":  "application/json",
            "User-Agent":    "mlops-dev-python/0.8.0",
            "Accept":        "application/json",
        }
        if extra:
            h.update(extra)
        return h

    def _send_once(self, method: str, url: str, req_headers: Dict[str, str], json: Optional[Dict], params: Optional[Dict], timeout: int):
        try:
            import requests as _r
        except ImportError:
            body_bytes = _json_mod.dumps(json).encode("utf-8") if json is not None else None
            return _stdlib_http(method, url, req_headers, body=body_bytes, params=params, timeout=timeout)
        if self._req_session is None:
            self._req_session = _r.Session()
        try:
            return self._req_session.request(
                method.upper(), url,
                headers=req_headers,
                json=json,
                params=params,
                timeout=timeout,
            )
        except _r.exceptions.ConnectionError as e:
            raise NetworkError(f"Cannot reach {url}: {e}") from e
        except _r.exceptions.Timeout:
            raise NetworkError(f"Request timed out: {url}")

    def request(
        self,
        method: str,
        path:   str,
        *,
        json:   Optional[Dict] = None,
        params: Optional[Dict] = None,
        headers: Optional[Dict] = None,
        timeout: Optional[int] = None,
    ) -> Dict[str, Any]:
        url = f"{self.base_url}{path}"
        req_headers = self._headers(headers)
        eff_timeout = timeout or self.timeout
        idempotent = method.upper() in ("GET", "HEAD")
        max_attempts = 3 if idempotent else 1
        resp = None
        for attempt in range(max_attempts):
            try:
                resp = self._send_once(method, url, req_headers, json, params, eff_timeout)
                if idempotent and resp.status_code in (502, 503, 504) and attempt + 1 < max_attempts:
                    _time_mod.sleep(0.5 * (attempt + 1))
                    continue
                break
            except NetworkError:
                if attempt + 1 < max_attempts:
                    _time_mod.sleep(0.5 * (attempt + 1))
                    continue
                raise

        # ── Error handling ─────────────────────────────────────────
        if resp.status_code == 401:
            raise AuthenticationError(
                "Invalid API key. Get yours at https://mlopsde.me/dashboard → Settings."
            )
        if resp.status_code == 402:
            try:
                body = resp.json()
                detail = body.get("error", "Device quota reached.")
            except Exception:
                detail = "Device quota reached for your current plan."
            raise DeviceLimitExceeded(
                f"{detail}\n"
                "  Why: Your workspace has reached its active hardware limit.\n"
                "  Fix: Upgrade at https://mlopsde.me/pricing or remove stale nodes with: mlops devices deregister <device_id>"
            )
        if resp.status_code == 404:
            try:    detail = resp.json().get("error", "not found")
            except Exception: detail = "not found"
            raise MLOpsError(f"Not found ({path}): {detail}")
        if resp.status_code in (400, 422):
            try:
                body = resp.json()
                detail = str(body.get("error", resp.text[:160]))
            except Exception:
                detail = resp.text[:160]
            low = detail.lower()
            if any(tok in low for tok in ("sha256", "checksum", "signature", "corrupt", "integrity")):
                raise ModelIntegrityError(
                    f"Model artifact verification failed ({path}): {detail}\n"
                    "  Fix: Recompute SHA-256 and push again with: mlops models push <file> --name <name> --tag <tag>"
                )
            if "health gate" in low or "gate" in low:
                raise DeploymentGateFailure(detail)
        if resp.status_code == 429:
            retry = resp.headers.get("Retry-After", "60")
            raise RateLimitError(
                f"Rate limited. Retry after {retry}s. "
                "Consider caching results or reducing poll frequency."
            )
        if resp.status_code >= 500:
            raise MLOpsError(
                f"Server error {resp.status_code}. "
                "Check https://mlopsde.me/status or email hello@mlopsde.me"
            )
        if not resp.ok:
            try:    detail = resp.json().get("error", resp.text[:120])
            except Exception: detail = resp.text[:120]
            raise MLOpsError(f"API error {resp.status_code}: {detail}")

        return _json_mod.loads(resp.text) if hasattr(resp, "text") and not callable(resp.json) else resp.json()

    def upload(
        self,
        path:  str,
        files: Dict,
        data:  Dict,
    ) -> Dict[str, Any]:
        """Multipart upload — used for model push."""
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "User-Agent":    "mlops-dev-python/0.8.0",
            "Accept":        "application/json",
        }
        url = f"{self.base_url}{path}"
        try:
            import requests as _r
        except ImportError:
            body_bytes, ctype = _encode_multipart(files, data)
            headers["Content-Type"] = ctype
            resp = _stdlib_http("POST", url, headers, body=body_bytes, timeout=300)
        else:
            try:
                resp = _r.post(url, files=files, data=data,
                               headers=headers, timeout=300)
            except _r.exceptions.ConnectionError as e:
                raise NetworkError(f"Upload failed — cannot reach {url}: {e}") from e

        if resp.status_code == 401:
            raise AuthenticationError("Invalid API key.")
        if not resp.ok:
            raise MLOpsError(f"Upload failed {resp.status_code}: {resp.text[:120]}")
        return _json_mod.loads(resp.text) if hasattr(resp, "text") and not callable(resp.json) else resp.json()
