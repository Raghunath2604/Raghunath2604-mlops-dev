"""Cryptographic Ed25519 model signing and portable BSDIFF40 binary delta utilities.

Canonical Ed25519 signature message format matches edge-agent/ota.go:
    mlops-artifact-v1:<name>:<tag>:<variant>:<sha256_lower>:<size_bytes>
"""

import base64
import bz2
import difflib
import os
import struct
from pathlib import Path
from typing import Tuple

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519

BSDIFF_MAGIC = b"BSDIFF40"


def _default_key_path() -> Path:
    if os.environ.get("VERCEL"):
        return Path("/tmp/mlops_ed25519.key")
    return Path(__file__).resolve().parents[2] / ".mlops_ed25519.key"


def load_or_create_signing_key() -> Tuple[ed25519.Ed25519PrivateKey, str]:
    """Load the persisted Ed25519 control-plane signing key or generate a stable one."""
    env_b64 = os.environ.get("MLOPS_ED25519_PRIVATE_KEY", "").strip()
    if env_b64:
        raw = base64.b64decode(env_b64)
        priv = ed25519.Ed25519PrivateKey.from_private_bytes(raw[:32])
        pub_b64 = base64.b64encode(
            priv.public_key().public_bytes(
                encoding=serialization.Encoding.Raw,
                format=serialization.PublicFormat.Raw,
            )
        ).decode("ascii")
        return priv, pub_b64

    key_path = _default_key_path()
    if key_path.exists():
        raw = key_path.read_bytes()
        if len(raw) == 32:
            priv = ed25519.Ed25519PrivateKey.from_private_bytes(raw)
        elif len(raw) > 32:
            raw_stripped = raw.strip()
            priv = ed25519.Ed25519PrivateKey.from_private_bytes(raw_stripped[:32]) if len(raw_stripped) >= 32 else None
        else:
            priv = None
        if priv is not None:
            pub_b64 = base64.b64encode(
                priv.public_key().public_bytes(
                    encoding=serialization.Encoding.Raw,
                    format=serialization.PublicFormat.Raw,
                )
            ).decode("ascii")
            return priv, pub_b64

    priv = ed25519.Ed25519PrivateKey.generate()
    raw_priv = priv.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption(),
    )
    try:
        key_path.write_bytes(raw_priv)
        try:
            os.chmod(key_path, 0o600)
        except Exception:
            pass
    except Exception:
        pass
    pub_b64 = base64.b64encode(
        priv.public_key().public_bytes(
            encoding=serialization.Encoding.Raw,
            format=serialization.PublicFormat.Raw,
        )
    ).decode("ascii")
    return priv, pub_b64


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
    """Sign artifact metadata + SHA-256 with Ed25519. Returns (signature_b64, pubkey_b64)."""
    priv, pub_b64 = load_or_create_signing_key()
    msg = canonical_artifact_message(model_name, tag, variant, sha256_hex, size_bytes)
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


def generate_bsdiff4_patch(old_data: bytes, new_data: bytes) -> bytes:
    """Generate a standard BSDIFF40 patch readable by bsdiff4 and Go ApplyBSDiff4Patch.

    Uses the C extension `bsdiff4` when present; otherwise constructs an exact BSDIFF40
    patch via difflib matching + stdlib bz2 compression so Windows/Linux work identically.
    """
    try:
        import bsdiff4  # type: ignore

        return bsdiff4.diff(old_data, new_data)
    except ImportError:
        pass

    ctrl_buf = bytearray()
    diff_buf = bytearray()
    extra_buf = bytearray()

    sm = difflib.SequenceMatcher(None, old_data, new_data, autojunk=False)
    old_pos = 0
    new_pos = 0

    for a_idx, b_idx, size in sm.get_matching_blocks():
        if b_idx > new_pos:
            # Emit unmatched gap before this matching block as an extra sequence.
            gap_len = b_idx - new_pos
            ctrl_buf.extend(_offtout(0))
            ctrl_buf.extend(_offtout(gap_len))
            ctrl_buf.extend(_offtout(a_idx - old_pos))
            extra_buf.extend(new_data[new_pos:b_idx])
            new_pos = b_idx
            old_pos = a_idx

        if size > 0:
            # Matched region produces zero-diff bytes in diff stream, compressing tightly.
            ctrl_buf.extend(_offtout(size))
            ctrl_buf.extend(_offtout(0))
            ctrl_buf.extend(_offtout(0))
            diff_buf.extend(b"\x00" * size)
            old_pos += size
            new_pos += size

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
