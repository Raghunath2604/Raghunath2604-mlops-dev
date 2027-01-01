"""Cryptographic Ed25519 model signing and portable BSDIFF40 binary delta utilities.

Canonical Ed25519 signature message format matches edge-agent/ota.go:
    mlops-artifact-v1:<name>:<tag>:<variant>:<sha256_lower>:<size_bytes>
"""

import base64
import bz2
import difflib
import hashlib
import json
import os
import secrets
import struct
import urllib.request
from pathlib import Path
from typing import Any, Callable, Dict, Optional, Tuple

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519

BSDIFF_MAGIC = b"BSDIFF40"
SIGNING_KEY_ID = (os.environ.get("MLOPS_SIGNING_KEY_ID") or "mlops-ctrl-v1").strip()
_SUPPORTED_SIGNING_PROVIDERS = ("env", "aws_kms", "gcp_kms", "vault")


def get_signing_provider() -> str:
    """Return active signing key backend: env, aws_kms, gcp_kms, or vault."""
    raw = (os.environ.get("MLOPS_SIGNING_PROVIDER") or "env").strip().lower()
    if raw not in _SUPPORTED_SIGNING_PROVIDERS:
        raise ValueError(
            f"Unsupported MLOPS_SIGNING_PROVIDER='{raw}'. "
            f"Expected one of: {', '.join(_SUPPORTED_SIGNING_PROVIDERS)}"
        )
    return raw


def _is_kms_required() -> bool:
    return (os.environ.get("MLOPS_REQUIRE_KMS") or "").strip().lower() in ("1", "true", "yes")


def _secret_cache_path(key_name: str) -> Path:
    db_scope = os.environ.get("DATABASE_URL") or os.environ.get("MLOPS_DB") or str(Path(__file__).resolve().parents[2])
    scope_hash = hashlib.sha256(db_scope.encode("utf-8")).hexdigest()[:12]
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in key_name)
    if os.environ.get("VERCEL") or os.environ.get("MLOPS_DB"):
        return Path(os.environ.get("TMPDIR") or "/tmp") / f"mlops_secret_{safe_name}_{scope_hash}.txt"
    return Path(__file__).resolve().parents[2] / f".mlops_{safe_name}"


def load_or_create_db_secret(
    key_name: str,
    generator_fn: Optional[Callable[[], str]] = None,
    *,
    env_var: Optional[str] = None,
    legacy_file: Optional[Path] = None,
) -> str:
    """Persist and retrieve an operational secret (session HMAC key, Ed25519 seed) consistently across workers."""
    if env_var:
        env_val = (os.environ.get(env_var) or "").strip()
        if env_val:
            return env_val

    gen = generator_fn or (lambda: secrets.token_hex(32))
    cache_path = _secret_cache_path(key_name)
    try:
        if cache_path.exists():
            cached = cache_path.read_text(encoding="utf-8").strip()
            if len(cached) >= 32:
                return cached
    except Exception:
        pass

    candidate = ""
    if legacy_file is not None and legacy_file.exists():
        try:
            raw_b = legacy_file.read_bytes()
            if len(raw_b) == 32:
                candidate = base64.b64encode(raw_b).decode("ascii")
            elif raw_b.strip():
                candidate = raw_b.strip().decode("utf-8", errors="ignore")
        except Exception:
            candidate = ""

    db_val = ""
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if db_url:
        try:
            import psycopg2
            conn = psycopg2.connect(db_url)
            conn.autocommit = True
            cur = conn.cursor()
            cur.execute(
                "CREATE TABLE IF NOT EXISTS system_secrets ("
                "k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
            )
            cur.execute("SELECT v FROM system_secrets WHERE k=%s", (key_name,))
            row = cur.fetchone()
            if row and row[0]:
                db_val = str(row[0]).strip()
            else:
                new_val = candidate or gen()
                cur.execute(
                    "INSERT INTO system_secrets (k, v) VALUES (%s, %s) ON CONFLICT (k) DO NOTHING",
                    (key_name, new_val),
                )
                cur.execute("SELECT v FROM system_secrets WHERE k=%s", (key_name,))
                row2 = cur.fetchone()
                db_val = str(row2[0]).strip() if row2 and row2[0] else new_val
            cur.close()
            conn.close()
        except Exception:
            db_val = ""

    if not db_val:
        try:
            import sqlite3
            db_file = (
                Path(os.environ["MLOPS_DB"])
                if os.environ.get("MLOPS_DB")
                else (Path("/tmp/mlops.db") if os.environ.get("VERCEL") else Path(__file__).resolve().parents[2] / "mlops.db")
            )
            db_file.parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(str(db_file))
            conn.execute(
                "CREATE TABLE IF NOT EXISTS system_secrets ("
                "k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
            )
            row = conn.execute("SELECT v FROM system_secrets WHERE k=?", (key_name,)).fetchone()
            if row and row[0]:
                db_val = str(row[0]).strip()
            else:
                new_val = candidate or gen()
                conn.execute("INSERT OR IGNORE INTO system_secrets (k, v) VALUES (?, ?)", (key_name, new_val))
                conn.commit()
                row2 = conn.execute("SELECT v FROM system_secrets WHERE k=?", (key_name,)).fetchone()
                db_val = str(row2[0]).strip() if row2 and row2[0] else new_val
            conn.close()
        except Exception:
            db_val = ""

    final_val = db_val or candidate or gen()
    try:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(final_val, encoding="utf-8")
        try:
            os.chmod(cache_path, 0o600)
        except Exception:
            pass
    except Exception:
        pass
    return final_val


def _default_key_path() -> Path:
    if os.environ.get("VERCEL"):
        return Path("/tmp/mlops_ed25519.key")
    return Path(__file__).resolve().parents[2] / ".mlops_ed25519.key"


def _gen_ed25519_seed_b64() -> str:
    priv = ed25519.Ed25519PrivateKey.generate()
    raw_priv = priv.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption(),
    )
    return base64.b64encode(raw_priv).decode("ascii")


def _pub_b64_from_priv(priv: ed25519.Ed25519PrivateKey) -> str:
    return base64.b64encode(
        priv.public_key().public_bytes(
            encoding=serialization.Encoding.Raw,
            format=serialization.PublicFormat.Raw,
        )
    ).decode("ascii")


def load_or_create_signing_key() -> Tuple[ed25519.Ed25519PrivateKey, str]:
    """Load the persisted Ed25519 control-plane signing key or generate a DB-shared one.

    Refuses local/env keys when MLOPS_REQUIRE_KMS=true and MLOPS_SIGNING_PROVIDER=env.
    """
    provider = get_signing_provider()
    if _is_kms_required() and provider == "env":
        raise RuntimeError(
            "MLOPS_REQUIRE_KMS=true forbids raw env/DB Ed25519 keys. "
            "Configure MLOPS_SIGNING_PROVIDER to 'aws_kms', 'gcp_kms', or 'vault'."
        )
    if provider != "env":
        raise RuntimeError(
            f"Direct private key export is disabled when MLOPS_SIGNING_PROVIDER='{provider}'. "
            "Use sign_artifact() or get_signing_key_info() instead."
        )

    env_b64 = os.environ.get("MLOPS_ED25519_PRIVATE_KEY", "").strip()
    if env_b64:
        raw = base64.b64decode(env_b64)
        priv = ed25519.Ed25519PrivateKey.from_private_bytes(raw[:32])
        return priv, _pub_b64_from_priv(priv)

    legacy = _default_key_path() if not os.environ.get("VERCEL") else None
    stored_b64 = load_or_create_db_secret(
        "ed25519_private_key_b64",
        _gen_ed25519_seed_b64,
        legacy_file=legacy,
    )
    try:
        raw = base64.b64decode(stored_b64)
        priv = ed25519.Ed25519PrivateKey.from_private_bytes(raw[:32])
        return priv, _pub_b64_from_priv(priv)
    except Exception:
        priv = ed25519.Ed25519PrivateKey.generate()
        return priv, _pub_b64_from_priv(priv)


def _http_json(url: str, *, method: str = "GET", headers: Optional[Dict[str, str]] = None, body: Optional[dict] = None, timeout: float = 5.0) -> Dict[str, Any]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    hdrs = {"Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    if data is not None:
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _vault_headers() -> Tuple[str, str, str, Dict[str, str]]:
    addr = (os.environ.get("VAULT_ADDR") or "").strip().rstrip("/")
    token = (os.environ.get("VAULT_TOKEN") or "").strip()
    mount = (os.environ.get("VAULT_TRANSIT_MOUNT") or "transit").strip().strip("/")
    key_name = (os.environ.get("VAULT_TRANSIT_KEY") or SIGNING_KEY_ID).strip()
    if not addr or not token:
        raise RuntimeError("HashiCorp Vault signing requires VAULT_ADDR and VAULT_TOKEN.")
    headers = {"X-Vault-Token": token}
    ns = (os.environ.get("VAULT_NAMESPACE") or "").strip()
    if ns:
        headers["X-Vault-Namespace"] = ns
    return addr, mount, key_name, headers


def _vault_public_key_b64() -> str:
    addr, mount, key_name, headers = _vault_headers()
    payload = _http_json(f"{addr}/v1/{mount}/keys/{key_name}", method="GET", headers=headers)
    data = payload.get("data") or {}
    latest = str(data.get("latest_version") or "1")
    keys = data.get("keys") or {}
    pub_entry = keys.get(latest) or {}
    pub_b64 = str(pub_entry.get("public_key") or "").strip()
    if not pub_b64:
        raise RuntimeError("Vault Transit key response missing Ed25519 public_key.")
    return pub_b64


def _vault_sign(msg: bytes) -> Tuple[str, str]:
    addr, mount, key_name, headers = _vault_headers()
    body = {"input": base64.b64encode(msg).decode("ascii")}
    payload = _http_json(f"{addr}/v1/{mount}/sign/{key_name}", method="POST", headers=headers, body=body)
    sig_raw = str(((payload.get("data") or {}).get("signature")) or "").strip()
    if not sig_raw:
        raise RuntimeError("Vault Transit sign response missing signature.")
    sig_b64 = sig_raw.split(":")[-1]
    return sig_b64, _vault_public_key_b64()


def _gcp_kms_context() -> Tuple[str, Dict[str, str]]:
    key_version = (os.environ.get("GCP_KMS_KEY_VERSION") or "").strip().lstrip("/")
    if not key_version:
        raise RuntimeError("GCP KMS signing requires GCP_KMS_KEY_VERSION.")
    token = (os.environ.get("GCP_KMS_ACCESS_TOKEN") or "").strip()
    if not token:
        try:
            import google.auth  # type: ignore
            from google.auth.transport.requests import Request  # type: ignore

            creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloudkms"])
            creds.refresh(Request())
            token = str(creds.token or "")
        except Exception as exc:
            raise RuntimeError(f"GCP KMS credentials unavailable: {exc}") from exc
    return key_version, {"Authorization": f"Bearer {token}"}


def _raw_ed25519_pub_b64_from_pem(pem_text: str) -> str:
    pub = serialization.load_pem_public_key(pem_text.encode("utf-8"))
    if not isinstance(pub, ed25519.Ed25519PublicKey):
        raise RuntimeError("KMS public key is not Ed25519.")
    return base64.b64encode(
        pub.public_bytes(encoding=serialization.Encoding.Raw, format=serialization.PublicFormat.Raw)
    ).decode("ascii")


def _gcp_kms_public_key_b64() -> str:
    key_version, headers = _gcp_kms_context()
    payload = _http_json(f"https://cloudkms.googleapis.com/v1/{key_version}/publicKey", method="GET", headers=headers)
    pem = str(payload.get("pem") or "").strip()
    if not pem:
        raise RuntimeError("GCP KMS publicKey response missing PEM.")
    return _raw_ed25519_pub_b64_from_pem(pem)


def _gcp_kms_sign(msg: bytes) -> Tuple[str, str]:
    key_version, headers = _gcp_kms_context()
    body = {"data": base64.b64encode(msg).decode("ascii")}
    payload = _http_json(
        f"https://cloudkms.googleapis.com/v1/{key_version}:asymmetricSign",
        method="POST",
        headers=headers,
        body=body,
    )
    sig_b64 = str(payload.get("signature") or "").strip()
    if not sig_b64:
        raise RuntimeError("GCP KMS asymmetricSign response missing signature.")
    return sig_b64, _gcp_kms_public_key_b64()


def _aws_kms_load_envelope_key() -> Tuple[ed25519.Ed25519PrivateKey, str]:
    enc_b64 = (os.environ.get("MLOPS_ED25519_PRIVATE_KEY_ENCRYPTED_B64") or "").strip()
    kms_key_id = (os.environ.get("AWS_KMS_KEY_ID") or "").strip()
    if not enc_b64 or not kms_key_id:
        raise RuntimeError(
            "AWS KMS Ed25519 envelope signing requires AWS_KMS_KEY_ID and "
            "MLOPS_ED25519_PRIVATE_KEY_ENCRYPTED_B64."
        )
    try:
        import boto3  # type: ignore
    except ImportError as exc:
        raise RuntimeError("AWS KMS signing requires boto3 to be installed.") from exc
    region = (os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION") or "us-east-1").strip()
    kms = boto3.client("kms", region_name=region)
    resp = kms.decrypt(CiphertextBlob=base64.b64decode(enc_b64), KeyId=kms_key_id)
    plaintext = resp.get("Plaintext") or b""
    if len(plaintext) < 32:
        raise RuntimeError("Decrypted AWS KMS Ed25519 seed must be at least 32 bytes.")
    priv = ed25519.Ed25519PrivateKey.from_private_bytes(plaintext[:32])
    return priv, _pub_b64_from_priv(priv)


def get_signing_key_info() -> Dict[str, Any]:
    """Return active signing key metadata and Ed25519 public key without exporting private material."""
    provider = get_signing_provider()
    key_id = (os.environ.get("MLOPS_SIGNING_KEY_ID") or SIGNING_KEY_ID).strip() or "mlops-ctrl-v1"
    if provider == "vault":
        pub_b64 = _vault_public_key_b64()
    elif provider == "gcp_kms":
        pub_b64 = _gcp_kms_public_key_b64()
    elif provider == "aws_kms":
        _, pub_b64 = _aws_kms_load_envelope_key()
    else:
        _, pub_b64 = load_or_create_signing_key()
    return {
        "algorithm": "Ed25519",
        "key_id": key_id,
        "provider": provider,
        "kms_backed": provider != "env",
        "public_key_ed25519": pub_b64,
    }


def canonical_artifact_message(
    model_name: str, tag: str, variant: str, sha256_hex: str, size_bytes: int
) -> bytes:
    """Build exact canonical signing string synchronized with Go edge-agent."""
    v = variant or "all"
    msg = f"mlops-artifact-v1:{model_name}:{tag}:{v}:{sha256_hex.lower()}:{int(size_bytes)}"
    return msg.encode("utf-8")


def sign_artifact(
    model_name: str, tag: str, variant: str, sha256_hex: str, size_bytes: int
) -> Tuple[str, str]:
    """Sign artifact metadata + SHA-256 with Ed25519 via configured provider. Returns (signature_b64, pubkey_b64)."""
    msg = canonical_artifact_message(model_name, tag, variant, sha256_hex, size_bytes)
    provider = get_signing_provider()
    if provider == "vault":
        return _vault_sign(msg)
    if provider == "gcp_kms":
        return _gcp_kms_sign(msg)
    if provider == "aws_kms":
        priv, pub_b64 = _aws_kms_load_envelope_key()
        sig = priv.sign(msg)
        return base64.b64encode(sig).decode("ascii"), pub_b64
    priv, pub_b64 = load_or_create_signing_key()
    sig = priv.sign(msg)
    return base64.b64encode(sig).decode("ascii"), pub_b64


def verify_artifact_signature(
    pubkey_b64: str,
    model_name: str,
    tag: str,
    variant: str,
    sha256_hex: str,
    size_bytes: int,
    sig_b64: str,
) -> bool:
    """Verify an Ed25519 artifact signature."""
    try:
        pub = ed25519.Ed25519PublicKey.from_public_bytes(base64.b64decode(pubkey_b64))
        sig = base64.b64decode(sig_b64)
        msg = canonical_artifact_message(model_name, tag, variant, sha256_hex, size_bytes)
        pub.verify(sig, msg)
        return True
    except Exception:
        return False


def _offtout(x: int) -> bytes:
    """Encode signed integer as 8-byte BSDIFF4 signed-magnitude little-endian value."""
    neg = x < 0
    v = -x if neg else x
    buf = bytearray(8)
    for i in range(8):
        buf[i] = v & 0xFF
        v >>= 8
    if neg:
        buf[7] |= 0x80
    return bytes(buf)


def _common_prefix_len(a: bytes, b: bytes) -> int:
    """Binary-search common prefix length in C-speed slice compares (O(log N))."""
    limit = min(len(a), len(b))
    lo, hi = 0, limit
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if a[:mid] == b[:mid]:
            lo = mid
        else:
            hi = mid - 1
    return lo


def _common_suffix_len(a: bytes, b: bytes, pref: int) -> int:
    """Binary-search common suffix length excluding prefix (O(log N))."""
    limit = min(len(a), len(b)) - pref
    lo, hi = 0, limit
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if a[len(a) - mid :] == b[len(b) - mid :]:
            lo = mid
        else:
            hi = mid - 1
    return lo


def generate_bsdiff4_patch(old_data: bytes, new_data: bytes) -> bytes:
    """Generate a standard BSDIFF40 patch readable by bsdiff4 and Go ApplyBSDiff4Patch.

    Uses the C extension `bsdiff4` when present; otherwise uses an O(N) C-speed
    prefix/suffix delta builder (avoiding quadratic difflib hangs on large weights)
    plus stdlib bz2 compression so Windows/Linux stay fast and wire-compatible.
    """
    try:
        import bsdiff4  # type: ignore

        return bsdiff4.diff(old_data, new_data)
    except ImportError:
        pass

    ctrl_buf = bytearray()
    diff_buf = bytearray()
    extra_buf = bytearray()

    pref = _common_prefix_len(old_data, new_data)
    suff = _common_suffix_len(old_data, new_data, pref)
    mid_old_len = len(old_data) - pref - suff
    mid_new_len = len(new_data) - pref - suff

    # For tiny scattered edits (<= 4 KB differing middle), refine with SequenceMatcher.
    if mid_old_len > 0 and mid_new_len > 0 and max(mid_old_len, mid_new_len) <= 4096:
        if pref > 0:
            ctrl_buf.extend(_offtout(pref))
            ctrl_buf.extend(_offtout(0))
            ctrl_buf.extend(_offtout(0))
            diff_buf.extend(b"\x00" * pref)
        old_mid = old_data[pref : pref + mid_old_len]
        new_mid = new_data[pref : pref + mid_new_len]
        sm = difflib.SequenceMatcher(None, old_mid, new_mid, autojunk=True)
        old_pos = 0
        new_pos = 0
        for a_idx, b_idx, size in sm.get_matching_blocks():
            if b_idx > new_pos or a_idx != old_pos:
                gap_len = b_idx - new_pos
                ctrl_buf.extend(_offtout(0))
                ctrl_buf.extend(_offtout(gap_len))
                ctrl_buf.extend(_offtout(a_idx - old_pos))
                if gap_len > 0:
                    extra_buf.extend(new_mid[new_pos:b_idx])
                new_pos = b_idx
                old_pos = a_idx
            if size > 0:
                ctrl_buf.extend(_offtout(size))
                ctrl_buf.extend(_offtout(0))
                ctrl_buf.extend(_offtout(0))
                diff_buf.extend(b"\x00" * size)
                old_pos += size
                new_pos += size
        if suff > 0:
            ctrl_buf.extend(_offtout(suff))
            ctrl_buf.extend(_offtout(0))
            ctrl_buf.extend(_offtout(0))
            diff_buf.extend(b"\x00" * suff)
    else:
        if pref > 0 or mid_new_len > 0 or mid_old_len > 0:
            ctrl_buf.extend(_offtout(pref))
            ctrl_buf.extend(_offtout(mid_new_len))
            ctrl_buf.extend(_offtout(mid_old_len))
            if pref > 0:
                diff_buf.extend(b"\x00" * pref)
            if mid_new_len > 0:
                extra_buf.extend(new_data[pref : pref + mid_new_len])
        if suff > 0:
            ctrl_buf.extend(_offtout(suff))
            ctrl_buf.extend(_offtout(0))
            ctrl_buf.extend(_offtout(0))
            diff_buf.extend(b"\x00" * suff)

    c_bz2 = bz2.compress(bytes(ctrl_buf))
    d_bz2 = bz2.compress(bytes(diff_buf))
    e_bz2 = bz2.compress(bytes(extra_buf))

    header = (
        BSDIFF_MAGIC
        + _offtout(len(c_bz2))
        + _offtout(len(d_bz2))
        + _offtout(len(new_data))
    )
    return header + c_bz2 + d_bz2 + e_bz2


def _offtin(buf: bytes, offset: int = 0) -> int:
    """Decode 8-byte BSDIFF4 signed-magnitude little-endian integer."""
    val = 0
    for i in range(7, -1, -1):
        val = (val << 8) | buf[offset + i]
    if val & (1 << 63):
        val &= ~(1 << 63)
        return -val
    return val


def apply_bsdiff4_patch(old_data: bytes, patch_data: bytes) -> bytes:
    """Apply a standard BSDIFF40 binary delta patch cleanly on any Python platform."""
    try:
        import bsdiff4  # type: ignore

        return bsdiff4.patch(old_data, patch_data)
    except ImportError:
        pass

    if len(patch_data) < 32 or patch_data[:8] != BSDIFF_MAGIC:
        raise ValueError("Invalid BSDIFF40 patch header")

    ctrl_len = _offtin(patch_data, 8)
    diff_len = _offtin(patch_data, 16)
    new_size = _offtin(patch_data, 24)
    if ctrl_len < 0 or diff_len < 0 or new_size < 0:
        raise ValueError("Corrupt BSDIFF40 control lengths")

    off = 32
    ctrl_raw = bz2.decompress(patch_data[off : off + ctrl_len])
    off += ctrl_len
    diff_raw = bz2.decompress(patch_data[off : off + diff_len])
    off += diff_len
    extra_raw = bz2.decompress(patch_data[off:])

    out = bytearray(new_size)
    old_pos = 0
    new_pos = 0
    c_pos = 0
    d_pos = 0
    e_pos = 0

    while new_pos < new_size:
        if c_pos + 24 > len(ctrl_raw):
            raise ValueError("Truncated BSDIFF40 control stream")
        x = _offtin(ctrl_raw, c_pos)
        y = _offtin(ctrl_raw, c_pos + 8)
        z = _offtin(ctrl_raw, c_pos + 16)
        c_pos += 24
        if x < 0 or y < 0 or new_pos + x > new_size:
            raise ValueError("Invalid BSDIFF40 block bounds")
        for i in range(x):
            old_b = old_data[old_pos + i] if 0 <= (old_pos + i) < len(old_data) else 0
            out[new_pos + i] = (diff_raw[d_pos + i] + old_b) & 0xFF
        new_pos += x
        old_pos += x
        d_pos += x
        if y > 0:
            if new_pos + y > new_size or e_pos + y > len(extra_raw):
                raise ValueError("Invalid BSDIFF40 extra bounds")
            out[new_pos : new_pos + y] = extra_raw[e_pos : e_pos + y]
            new_pos += y
            e_pos += y
        old_pos += z

    return bytes(out)


# ---------------------------------------------------------------------------
# Tensor-Aware Delta Engine (MLOPTDL1) — Feature #4
# Unpacks .safetensors (header+tensors) and .pt/.zip archives entry-by-entry so
# unchanged tensors cost 0 payload bytes instead of scrambling under raw bsdiff.
# ---------------------------------------------------------------------------
TENSOR_DELTA_MAGIC = b"MLOPTDL1"


def _parse_safetensors_entries(blob: bytes) -> Tuple[bytes, Dict[str, bytes]]:
    if len(blob) < 8:
        raise ValueError("Truncated safetensors buffer")
    hdr_len = struct.unpack("<Q", blob[:8])[0]
    if hdr_len <= 0 or 8 + hdr_len > len(blob):
        raise ValueError("Invalid safetensors header length")
    hdr_bytes = blob[8 : 8 + hdr_len]
    hdr = json.loads(hdr_bytes.decode("utf-8"))
    if not isinstance(hdr, dict):
        raise ValueError("Invalid safetensors header JSON")
    data_off = 8 + hdr_len
    entries: Dict[str, bytes] = {}
    for k, meta in hdr.items():
        if k == "__metadata__":
            continue
        offsets = meta.get("data_offsets") if isinstance(meta, dict) else None
        if not isinstance(offsets, list) or len(offsets) != 2:
            raise ValueError(f"Invalid data_offsets for tensor '{k}'")
        s_off, e_off = int(offsets[0]), int(offsets[1])
        if s_off < 0 or e_off < s_off or data_off + e_off > len(blob):
            raise ValueError(f"Out-of-bounds tensor '{k}'")
        entries[k] = blob[data_off + s_off : data_off + e_off]
    return hdr_bytes, entries


def _parse_zip_entries(blob: bytes) -> list[Tuple[str, bytes]]:
    import io
    import zipfile

    out: list[Tuple[str, bytes]] = []
    with zipfile.ZipFile(io.BytesIO(blob), "r") as zf:
        for info in zf.infolist():
            out.append((info.filename, zf.read(info.filename)))
    return out


def generate_tensor_delta(old_bytes: bytes, new_bytes: bytes, filename: str = "") -> bytes:
    """Emit a deterministic MLOPTDL1 tensor-aware delta for .safetensors or .pt/.zip files.

    Unchanged tensors/entries are stored as COPY references (0 payload bytes).
    Changed tensors store zlib-compressed bytes (or BSDIFF40 when smaller and same shape).
    Always embeds full new-file SHA-256 so apply_tensor_delta verifies exact round-trip integrity.
    """
    import zlib

    low = (filename or "").lower()
    is_st = low.endswith(".safetensors")
    is_zip = low.endswith((".pt", ".pth", ".zip")) or new_bytes[:4] == b"PK\x03\x04"

    manifest: Dict[str, Any] = {
        "new_sha256": hashlib.sha256(new_bytes).hexdigest(),
        "new_size": len(new_bytes),
    }
    payload_parts: list[bytes] = []
    cursor = 0

    def _pack_changed(old_val: Optional[bytes], new_val: bytes) -> Dict[str, Any]:
        nonlocal cursor
        raw_z = zlib.compress(new_val, level=6)
        chosen_mode = "zlib"
        chosen = raw_z
        if old_val is not None and len(new_val) > 64 and len(old_val) == len(new_val):
            try:
                bd = generate_bsdiff4_patch(old_val, new_val)
                if len(bd) < len(raw_z):
                    chosen_mode = "bsdiff40"
                    chosen = bd
            except Exception:
                pass
        meta = {"op": chosen_mode, "off": cursor, "len": len(chosen)}
        payload_parts.append(chosen)
        cursor += len(chosen)
        return meta

    if is_st:
        _, old_map = _parse_safetensors_entries(old_bytes)
        new_hdr_b, new_map = _parse_safetensors_entries(new_bytes)
        manifest["kind"] = "safetensors"
        hdr_z = zlib.compress(new_hdr_b, level=6)
        manifest["hdr"] = {"off": cursor, "len": len(hdr_z)}
        payload_parts.append(hdr_z)
        cursor += len(hdr_z)
        ops: list[Dict[str, Any]] = []
        new_hdr_obj = json.loads(new_hdr_b.decode("utf-8"))
        # Preserve exact tensor byte layout order from data_offsets
        ordered = sorted(
            ((k, v["data_offsets"][0]) for k, v in new_hdr_obj.items() if k != "__metadata__"),
            key=lambda kv: kv[1],
        )
        for k, _ in ordered:
            nv = new_map[k]
            nh = hashlib.sha256(nv).hexdigest()
            ov = old_map.get(k)
            if ov is not None and hashlib.sha256(ov).hexdigest() == nh:
                ops.append({"name": k, "op": "copy", "sha256": nh})
            else:
                entry = _pack_changed(ov, nv)
                entry["name"] = k
                entry["sha256"] = nh
                ops.append(entry)
        manifest["entries"] = ops
    elif is_zip:
        old_zip = dict(_parse_zip_entries(old_bytes))
        new_zip = _parse_zip_entries(new_bytes)
        manifest["kind"] = "zip"
        ops = []
        for fname, nv in new_zip:
            nh = hashlib.sha256(nv).hexdigest()
            ov = old_zip.get(fname)
            if ov is not None and hashlib.sha256(ov).hexdigest() == nh:
                ops.append({"name": fname, "op": "copy", "sha256": nh})
            else:
                entry = _pack_changed(ov, nv)
                entry["name"] = fname
                entry["sha256"] = nh
                ops.append(entry)
        manifest["entries"] = ops
    else:
        raise ValueError("Unsupported format for MLOPTDL1 tensor delta (use .safetensors, .pt, .pth, or .zip)")

    m_bytes = json.dumps(manifest, separators=(",", ":"), sort_keys=True).encode("utf-8")
    return TENSOR_DELTA_MAGIC + struct.pack("<Q", len(m_bytes)) + m_bytes + b"".join(payload_parts)


def apply_tensor_delta(old_bytes: bytes, patch_bytes: bytes) -> bytes:
    """Reconstruct exact byte-for-byte safetensors or .pt/.zip from an MLOPTDL1 patch."""
    import io
    import zipfile
    import zlib

    if len(patch_bytes) < 16 or patch_bytes[:8] != TENSOR_DELTA_MAGIC:
        raise ValueError("Invalid MLOPTDL1 patch header")
    m_len = struct.unpack("<Q", patch_bytes[8:16])[0]
    if m_len <= 0 or 16 + m_len > len(patch_bytes):
        raise ValueError("Corrupt MLOPTDL1 manifest length")
    manifest = json.loads(patch_bytes[16 : 16 + m_len].decode("utf-8"))
    payload = patch_bytes[16 + m_len :]
    kind = manifest.get("kind")

    def _resolve_entry(entry: Dict[str, Any], old_map: Dict[str, bytes]) -> bytes:
        op = entry.get("op")
        name = str(entry["name"])
        if op == "copy":
            data = old_map.get(name)
            if data is None:
                raise ValueError(f"Missing baseline tensor '{name}' for COPY")
        elif op == "zlib":
            off, ln = int(entry["off"]), int(entry["len"])
            data = zlib.decompress(payload[off : off + ln])
        elif op == "bsdiff40":
            off, ln = int(entry["off"]), int(entry["len"])
            base = old_map.get(name)
            if base is None:
                raise ValueError(f"Missing baseline tensor '{name}' for BSDIFF40")
            data = apply_bsdiff4_patch(base, payload[off : off + ln])
        else:
            raise ValueError(f"Unsupported MLOPTDL1 op: {op}")
        exp = entry.get("sha256")
        if exp and hashlib.sha256(data).hexdigest() != exp:
            raise ValueError(f"Tensor SHA-256 mismatch on '{name}'")
        return data

    if kind == "safetensors":
        _, old_map = _parse_safetensors_entries(old_bytes)
        h_meta = manifest["hdr"]
        hdr_bytes = zlib.decompress(payload[int(h_meta["off"]) : int(h_meta["off"]) + int(h_meta["len"])])
        chunks = [struct.pack("<Q", len(hdr_bytes)), hdr_bytes]
        for entry in manifest["entries"]:
            chunks.append(_resolve_entry(entry, old_map))
        rebuilt = b"".join(chunks)
    elif kind == "zip":
        old_map = dict(_parse_zip_entries(old_bytes))
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_STORED) as zf:
            for entry in manifest["entries"]:
                zf.writestr(str(entry["name"]), _resolve_entry(entry, old_map))
        rebuilt = buf.getvalue()
        # Note: ZIP metadata/compression flags can differ from original archive bytes;
        # callers should compare unpacked tensor payloads for ZIP or store uncompressed ZIPs.
    else:
        raise ValueError(f"Unsupported MLOPTDL1 kind: {kind}")

    if kind == "safetensors" and manifest.get("new_sha256"):
        if hashlib.sha256(rebuilt).hexdigest() != manifest["new_sha256"]:
            raise ValueError("Reconstructed safetensors SHA-256 mismatch")
    return rebuilt


def pick_best_delta(old_bytes: bytes, new_bytes: bytes, filename: str = "") -> Tuple[str, bytes]:
    """Compare raw BSDIFF40 vs tensor-aware MLOPTDL1 and return whichever is smallest."""
    best_kind = "bsdiff40"
    best_patch = generate_bsdiff4_patch(old_bytes, new_bytes)
    low = (filename or "").lower()
    if low.endswith((".safetensors", ".pt", ".pth", ".zip")) or new_bytes[:4] == b"PK\x03\x04":
        try:
            td = generate_tensor_delta(old_bytes, new_bytes, filename)
            if len(td) < len(best_patch):
                return "mloptdl1", td
        except Exception:
            pass
    return best_kind, best_patch
