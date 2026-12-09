"""HTTP layer — all API calls go through here."""
import os
import json
from typing import Any, Dict, Optional

from .exceptions import (
    MLOpsError, AuthenticationError,
    DeploymentGateFailure, DeviceLimitExceeded,
    ModelIntegrityError, RateLimitError, NetworkError,
)

DEFAULT_BASE = "https://mlopsde.me/v1"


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

    def _headers(self, extra: Optional[Dict] = None) -> Dict[str, str]:
        h = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type":  "application/json",
            "User-Agent":    "mlops-dev-python/0.7.0",
            "Accept":        "application/json",
        }
        if extra:
            h.update(extra)
        return h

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
        try:
            import requests as _r
        except ImportError:
            raise MLOpsError(
                "requests is required: pip install mlops-dev"
            )

        url = f"{self.base_url}{path}"
        try:
            resp = _r.request(
                method.upper(), url,
                headers=self._headers(headers),
                json=json,
                params=params,
                timeout=timeout or self.timeout,
            )
        except _r.exceptions.ConnectionError as e:
            raise NetworkError(f"Cannot reach {url}: {e}") from e
        except _r.exceptions.Timeout:
            raise NetworkError(f"Request timed out: {url}")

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
            except: detail = "not found"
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
            except: detail = resp.text[:120]
            raise MLOpsError(f"API error {resp.status_code}: {detail}")

        return resp.json()

    def upload(
        self,
        path:  str,
        files: Dict,
        data:  Dict,
    ) -> Dict[str, Any]:
        """Multipart upload — used for model push."""
        try:
            import requests as _r
        except ImportError:
            raise MLOpsError("requests is required: pip install mlops-dev")

        # Do NOT set Content-Type here — requests sets it automatically
        # for multipart/form-data including the boundary parameter.
        # Setting it manually breaks the upload.
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "User-Agent":    "mlops-dev-python/0.7.0",
            "Accept":        "application/json",
        }
        url = f"{self.base_url}{path}"
        try:
            resp = _r.post(url, files=files, data=data,
                           headers=headers, timeout=300)
        except _r.exceptions.ConnectionError as e:
            raise NetworkError(f"Upload failed — cannot reach {url}: {e}") from e

        if resp.status_code == 401:
            raise AuthenticationError("Invalid API key.")
        if not resp.ok:
            raise MLOpsError(f"Upload failed {resp.status_code}: {resp.text[:120]}")
        return resp.json()
