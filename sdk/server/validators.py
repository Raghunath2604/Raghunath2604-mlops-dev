"""Domain 8: Strict pure-stdlib API boundary schema validation (Zod-equivalent contracts)."""

from __future__ import annotations

import base64
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple


def clean_env(key: str, default: str = "") -> str:
    """Read an env var stripped of surrounding whitespace and matching quotes."""
    val = (os.environ.get(key) or default).strip()
    if len(val) >= 2 and ((val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'"))):
        val = val[1:-1].strip()
    return val

_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")
_MODEL_TAG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
_STRATEGIES = frozenset({"direct", "canary", "staged", "rolling", "blue_green", "shadow"})


def validation_error(errors: Dict[str, str]) -> Tuple[Dict[str, Any], int]:
    return {
        "error": "Request failed schema validation.",
        "code": "VALIDATION_ERROR",
        "fields": errors,
    }, 400


def validate_device_register(payload: Any) -> Optional[Tuple[Dict[str, Any], int]]:
    if not isinstance(payload, dict):
        return validation_error({"body": "Expected JSON object."})
    errs: Dict[str, str] = {}
    name = payload.get("name")
    if not isinstance(name, str) or not name.strip():
        errs["name"] = "Required non-empty string."
    elif len(name.strip()) > 120:
        errs["name"] = "Must be <= 120 characters."
    for opt in ("hardware", "hw_class", "arch", "os"):
        if opt in payload and payload[opt] is not None:
            if not isinstance(payload[opt], str) or len(payload[opt]) > 64:
                errs[opt] = "Must be a string <= 64 characters."
    return validation_error(errs) if errs else None


def validate_deployment_create(payload: Any) -> Optional[Tuple[Dict[str, Any], int]]:
    if not isinstance(payload, dict):
        return validation_error({"body": "Expected JSON object."})
    errs: Dict[str, str] = {}
    model_name = payload.get("model_name")
    if not isinstance(model_name, str) or not model_name.strip():
        errs["model_name"] = "Required non-empty string."
    elif not _ID_RE.match(model_name.strip()):
        errs["model_name"] = "Contains invalid characters."
    tag = payload.get("model_tag") or payload.get("model_ver")
    if tag is not None and (not isinstance(tag, str) or not _MODEL_TAG_RE.match(tag.strip())):
        errs["model_tag"] = "Invalid tag format (alphanumeric, '.', '_', '-')."
    strategy = payload.get("strategy")
    if strategy is not None and (not isinstance(strategy, str) or strategy.strip().lower() not in _STRATEGIES):
        errs["strategy"] = f"Must be one of {sorted(_STRATEGIES)}."
    target = payload.get("target")
    if target is not None and (not isinstance(target, str) or len(target.strip()) > 128):
        errs["target"] = "Must be a string <= 128 characters."
    if "stages" in payload and payload["stages"] is not None and not isinstance(payload["stages"], list):
        errs["stages"] = "Must be a JSON array."
    if "health_gate" in payload and payload["health_gate"] is not None and not isinstance(payload["health_gate"], dict):
        errs["health_gate"] = "Must be a JSON object."
    if "canary_rings" in payload and payload["canary_rings"] is not None:
        rings = payload["canary_rings"]
        if not isinstance(rings, list) or not rings or not all(isinstance(r, (int, float)) and 1 <= r <= 100 for r in rings):
            errs["canary_rings"] = "Must be a non-empty array of percentages between 1 and 100."
    return validation_error(errs) if errs else None


def validate_copilot_query(payload: Any) -> Optional[Tuple[Dict[str, Any], int]]:
    if not isinstance(payload, dict):
        return validation_error({"body": "Expected JSON object."})
    errs: Dict[str, str] = {}
    q = payload.get("question") or payload.get("query")
    if not isinstance(q, str) or not q.strip():
        errs["question"] = "Required non-empty string."
    elif len(q) > 2000:
        errs["question"] = "Must be <= 2000 characters."
    if "sql" in payload and payload["sql"] is not None:
        if not isinstance(payload["sql"], str) or len(payload["sql"]) > 4000:
            errs["sql"] = "Optional SQL diagnostic must be a string <= 4000 characters."
    return validation_error(errs) if errs else None


def encode_cursor(sort_key: str, item_id: str) -> str:
    raw = json.dumps({"k": str(sort_key), "id": str(item_id)}, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def decode_cursor(cursor_str: Optional[str]) -> Optional[Tuple[str, str]]:
    if not cursor_str or not isinstance(cursor_str, str) or len(cursor_str) > 512:
        return None
    try:
        padded = cursor_str + "=" * (-len(cursor_str) % 4)
        obj = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        if isinstance(obj, dict) and "k" in obj and "id" in obj:
            return str(obj["k"]), str(obj["id"])
    except Exception:
        return None
    return None
