"""Module 5: Control-Plane SLM Ops Copilot & Active Learning Hard-Example Engine.

Design rule:
- Edge daemon stays <8 MB and deterministic.
- Ops Copilot runs on the control plane using strictly read-only SQL/API diagnostic
  tools backed by real SQLite/PostgreSQL fleet state, with optional 3B SLM synthesis
  when SLM_ENDPOINT (e.g. Ollama / llama.cpp Qwen 2.5 3B or Phi-3.5) is configured.
"""

import json
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


READONLY_FORBIDDEN = re.compile(
    r"\b("
    r"INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|"
    r"PRAGMA|GRANT|REVOKE|COPY|VACUUM|REINDEX|CALL|DO|SET|RESET|PREPARE|EXECUTE|"
    r"pg_sleep|pg_read_file|pg_write_file|pg_execute_server_program|dblink|"
    r"lo_import|lo_export|pg_terminate_backend|pg_cancel_backend|"
    r"information_schema|pg_catalog|pg_shadow|pg_authid|"
    r"api_keys|tenant_api_keys|verification_codes|auth_lockouts|team_invites|idempotency_keys"
    r")\b",
    re.IGNORECASE,
)
_SQL_COMMENTS = re.compile(r"(--|/\*|\*/|#)")
_SQL_LIMIT_RE = re.compile(r"\bLIMIT\s+(\d+\b|\?|%s)", re.IGNORECASE)
MAX_COPILOT_SQL_LIMIT = 100
COPILOT_STATEMENT_TIMEOUT_MS = 2000


class SQLGuardrailError(ValueError):
    """Raised when a SQL statement fails read-only AST/keyword guardrails."""


def validate_and_sanitize_readonly_sql(query: str, max_limit: int = MAX_COPILOT_SQL_LIMIT) -> str:
    """Parse and enforce strict SELECT-only SQL guardrails, single statement, no comments, and LIMIT <= 100."""
    if not isinstance(query, str) or not query.strip():
        raise SQLGuardrailError("SQL query must be a non-empty string.")
    clean = query.strip()
    if _SQL_COMMENTS.search(clean):
        raise SQLGuardrailError("SQL comments (--, /* */, #) are forbidden in read-only Copilot queries.")
    # Allow at most one optional trailing semicolon; reject stacked statements
    if clean.endswith(";"):
        clean = clean[:-1].strip()
    if ";" in clean:
        raise SQLGuardrailError("Multiple/stacked SQL statements are forbidden.")
    upper = clean.upper()
    if not upper.startswith("SELECT "):
        raise SQLGuardrailError("Only single read-only SELECT statements are permitted.")
    if "INTO " in upper and "SELECT " in upper:
        # Block SELECT ... INTO temp_table writes
        if re.search(r"\bSELECT\b.+\bINTO\b", clean, re.IGNORECASE | re.DOTALL):
            raise SQLGuardrailError("SELECT INTO is forbidden in read-only Copilot queries.")
    bad = READONLY_FORBIDDEN.search(clean)
    if bad:
        raise SQLGuardrailError(f"Forbidden SQL keyword/function '{bad.group(1)}' rejected by guardrail.")
    # Enforce hard LIMIT <= max_limit (100); keep parameterized LIMIT ? / %s intact (callers clamp params)
    lim_match = _SQL_LIMIT_RE.search(clean)
    if lim_match:
        tok = lim_match.group(1)
        if tok.isdigit() and int(tok) > max_limit:
            clean = _SQL_LIMIT_RE.sub(f"LIMIT {max_limit}", clean, count=1)
    else:
        clean = f"{clean} LIMIT {max_limit}"
    return clean


def _rows_to_dicts(rows: Any) -> List[Dict[str, Any]]:
    out = []
    for r in rows or []:
        if isinstance(r, dict):
            out.append(dict(r))
        elif hasattr(r, "keys"):
            out.append(dict(r))
        else:
            out.append({"value": str(r)})
    return out


def _open_copilot_ro_connection():
    """Optionally open a dedicated SELECT-only PostgreSQL role connection when COPILOT_DATABASE_URL is set."""
    ro_url = (os.environ.get("COPILOT_DATABASE_URL") or "").strip()
    if not ro_url:
        return None
    try:
        import psycopg2
        import psycopg2.extras
        conn = psycopg2.connect(ro_url, connect_timeout=3)
        conn.autocommit = True
        # Set read-only & statement_timeout post-connect so Neon/PgBouncer poolers accept the connection.
        with conn.cursor() as cur:
            cur.execute("SET default_transaction_read_only = on")
            cur.execute(f"SET statement_timeout = {COPILOT_STATEMENT_TIMEOUT_MS}")
        return conn
    except Exception:
        return None


def execute_readonly_sql(db: Any, query: str, params: tuple = ()) -> List[Dict[str, Any]]:
    """Execute strictly read-only SELECT queries with keyword guardrails, 2000ms timeout, and LIMIT <= 100."""
    safe_sql = validate_and_sanitize_readonly_sql(query, max_limit=MAX_COPILOT_SQL_LIMIT)
    is_pg = bool(getattr(db, "is_pg", False))
    ro_conn = _open_copilot_ro_connection() if is_pg else None
    if ro_conn is not None:
        try:
            import psycopg2.extras
            pg_sql = safe_sql.replace("?", "%s")
            with ro_conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute(pg_sql, params)
                return _rows_to_dicts(cur.fetchall())
        finally:
            try:
                ro_conn.close()
            except Exception:
                pass
    if is_pg:
        try:
            db.execute(f"SET statement_timeout = {COPILOT_STATEMENT_TIMEOUT_MS}")
        except Exception:
            pass
    cur = db.execute(safe_sql, params)
    rows = cur.fetchall()
    return _rows_to_dicts(rows)


def tool_fleet_summary(db: Any, owner_id: str, is_admin: bool) -> Dict[str, Any]:
    """Read-only tool: summarize device fleet health, drift counts, and hardware classes."""
    where = "" if is_admin else "WHERE owner_id = ?"
    params = () if is_admin else (owner_id,)
    rows = execute_readonly_sql(
        db,
        f"SELECT id, name, hw_class, status, model_name, model_tag, drift_score, latency_ms, last_seen FROM devices {where}",
        params,
    )
    total = len(rows)
    online = sum(1 for r in rows if r.get("status") == "online")
    drifting = [r for r in rows if (r.get("drift_score") or 0) >= 0.40 or r.get("status") in ("drift", "warning")]
    by_hw: Dict[str, int] = {}
    for r in rows:
        hw = r.get("hw_class") or "unknown"
        by_hw[hw] = by_hw.get(hw, 0) + 1
    return {
        "total_devices": total,
        "online": online,
        "drifting_count": len(drifting),
        "drifting_devices": drifting[:10],
        "hardware_breakdown": by_hw,
    }


def tool_recent_incidents(db: Any, owner_id: str, is_admin: bool, limit: int = 10) -> List[Dict[str, Any]]:
    """Read-only tool: fetch recent autonomous rollback incidents."""
    where = "" if is_admin else "WHERE owner_id = ?"
    params = (limit,) if is_admin else (owner_id, limit)
    return execute_readonly_sql(
        db,
        f"SELECT id, device_id, model_name, from_tag, to_tag, trigger_reason, rollback_ms, kl_score, temp_peak_c, mem_used_pct, postmortem_md, created_at "
        f"FROM copilot_incidents {where} ORDER BY created_at DESC LIMIT ?",
        params,
    )


def tool_hard_examples(db: Any, owner_id: str, is_admin: bool, limit: int = 20) -> List[Dict[str, Any]]:
    """Read-only tool: inspect curated perceptual-hash hard examples from edge drift."""
    where = "" if is_admin else "WHERE owner_id = ?"
    params = (limit,) if is_admin else (owner_id, limit)
    return execute_readonly_sql(
        db,
        f"SELECT id, device_id, model_name, model_tag, phash, kl_score, confidence, metadata, sample_b64, status, created_at "
        f"FROM hard_examples {where} ORDER BY created_at DESC LIMIT ?",
        params,
    )


def generate_incident_postmortem(incident: Dict[str, Any], recent_hard_examples: Optional[List[Dict[str, Any]]] = None) -> str:
    """Synthesize a plain-English engineering post-mortem for an edge rollback incident."""
    dev = incident.get("device_id", "unknown-device")
    model = incident.get("model_name", "unknown-model")
    from_tag = incident.get("from_tag") or "candidate"
    to_tag = incident.get("to_tag") or "baseline"
    reason = incident.get("trigger_reason", "health_gate_trip")
    rb_ms = float(incident.get("rollback_ms") or 0.0)
    kl = float(incident.get("kl_score") or 0.0)
    temp = float(incident.get("temp_peak_c") or 0.0)
    mem = float(incident.get("mem_used_pct") or 0.0)
    ts = incident.get("created_at") or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    causes = []
    actions = []
    lower_reason = reason.lower()
    if "thermal" in lower_reason or temp >= 82.0:
        causes.append(f"SoC peak temperature reached {temp:.1f}°C triggering thermal protection.")
        actions.append("Inspect heatsink airflow or throttle FPS / switch to INT8 quantized engine.")
    if "memory" in lower_reason or "oom" in lower_reason or mem >= 88.0:
        causes.append(f"Unified RAM pressure reached {mem:.1f}% approaching cgroups v2 MemoryMax.")
        actions.append("Reduce inference batch size or lower GGUF context window; tune MLOPS_MEM_MAX_MB.")
    if "kl" in lower_reason or "drift" in lower_reason or kl >= 0.4:
        causes.append(f"Feature distribution diverged significantly (KL={kl:.3f}) relative to deploy baseline.")
        actions.append("Inspect captured hard examples in Active Learning queue and fine-tune LoRA / ONNX weights.")
    if "confidence" in lower_reason:
        causes.append("Mean detection confidence collapsed below production safety gate.")
        actions.append("Review anomalous edge frames under /v1/active-learning/samples before re-deploying canary.")
    if "crash" in lower_reason:
        causes.append("Inference child process exited repeatedly after slot swap.")
        actions.append("Verify CUDA/Hailo/RKNN runtime ABI compatibility against board target variant.")
    if not causes:
        causes.append(f"Local watchdog detected trigger `{reason}`.")
        actions.append("Audit device logs via `mlops devices logs` and inspect active slot manifest.")

    he_note = ""
    if recent_hard_examples:
        he_note = f"- **Active Learning Capture:** {len(recent_hard_examples)} deduplicated anomalous sample(s) preserved for retraining.\n"

    return (
        f"### Incident Post-Mortem — {dev} ({ts})\n"
        f"- **Summary:** `{model}` automatically reverted from `{from_tag}` to `{to_tag}` in **{rb_ms:.1f} ms** (`{reason}`).\n"
        f"- **Root Cause Analysis:** {' '.join(causes)}\n"
        f"- **Telemetry Snapshot:** KL=`{kl:.3f}` · RAM=`{mem:.1f}%` · SoC Temp=`{temp:.1f}°C`\n"
        f"{he_note}"
        f"- **Recommended Action:** {' '.join(actions)}"
    )


def _optional_slm_completion(question: str, context_json: str) -> Optional[str]:
    """Call optional control-plane 3B SLM (Ollama/OpenAI compatible) with strict timeout & circuit breaker."""
    endpoint = os.environ.get("SLM_ENDPOINT", "").strip()
    if not endpoint:
        return None
    model = os.environ.get("SLM_MODEL", "qwen2.5:3b")
    try:
        timeout_s = max(1.0, min(15.0, float(os.environ.get("SLM_TIMEOUT_S", "8.0"))))
    except ValueError:
        timeout_s = 8.0
    try:
        from resilience import CircuitOpenError, get_breaker
        breaker = get_breaker("slm", failure_threshold=3, reset_timeout_s=30.0)
    except Exception:
        breaker = None
        CircuitOpenError = RuntimeError

    def _do_call() -> Optional[str]:
        import requests

        resp = requests.post(
            endpoint,
            json={
                "model": model,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You are mlopsde.me's Control-Plane Ops Copilot. Answer strictly from the provided "
                            "JSON fleet database snapshot. Never invent devices, numbers, or metrics."
                        ),
                    },
                    {
                        "role": "user",
                        "content": f"Fleet Database Snapshot:\n{context_json}\n\nOperator Question: {question}",
                    },
                ],
                "stream": False,
            },
            timeout=(min(3.0, timeout_s), timeout_s),
        )
        if resp.status_code >= 500:
            raise RuntimeError(f"SLM upstream HTTP {resp.status_code}")
        if resp.status_code == 200:
            data = resp.json()
            if "message" in data and isinstance(data["message"], dict):
                return data["message"].get("content")
            if "choices" in data and data["choices"]:
                return data["choices"][0].get("message", {}).get("content")
        return None

    try:
        if breaker is not None:
            return breaker.call(_do_call)
        return _do_call()
    except (CircuitOpenError, Exception):
        return None


def answer_copilot_query(db: Any, owner_id: str, is_admin: bool, question: str) -> Dict[str, Any]:
    """Run read-only fleet diagnostic tools and answer natural-language operator queries."""
    summary = tool_fleet_summary(db, owner_id, is_admin)
    incidents = tool_recent_incidents(db, owner_id, is_admin, limit=10)
    hard_examples = tool_hard_examples(db, owner_id, is_admin, limit=15)

    q_lower = (question or "").lower()
    where_base = [] if is_admin else ["owner_id = ?"]
    params: List[Any] = [] if is_admin else [owner_id]

    for hw_candidate in ("rk3588", "jetson_orin", "jetson_nano", "rpi5", "rpi4", "coral", "x86_64"):
        if hw_candidate in q_lower:
            where_base.append("LOWER(hw_class) LIKE ?")
            params.append(f"%{hw_candidate}%")

    # Parse natural-language percentage or scalar drift thresholds e.g. ">5% drift" -> 0.05
    pct_match = re.search(r">\s*(\d+(?:\.\d+)?)\s*%\s*drift", q_lower)
    scalar_match = re.search(r">\s*(\d+(?:\.\d+)?)\s*drift", q_lower)
    if pct_match:
        where_base.append("drift_score > ?")
        params.append(float(pct_match.group(1)) / 100.0)
    elif scalar_match:
        where_base.append("drift_score > ?")
        params.append(float(scalar_match.group(1)))
    elif "drift" in q_lower or "alert" in q_lower:
        where_base.append("(drift_score >= 0.40 OR status IN ('drift', 'warning'))")
    if "offline" in q_lower:
        where_base.append("status = 'offline'")

    where_sql = ("WHERE " + " AND ".join(where_base)) if where_base else ""
    matched_devices = execute_readonly_sql(
        db,
        f"SELECT id, name, hw_class, status, model_name, model_tag, drift_score, latency_ms FROM devices {where_sql} LIMIT 50",
        tuple(params),
    )

    # Filter natural-language firmware/model version constraints e.g. "firmware <2.1" or "version <2.1"
    ver_match = re.search(r"(?:firmware|ver|version)\s*<\s*v?(\d+(?:\.\d+)*)", q_lower)
    if ver_match:
        target_tup = tuple(int(p) for p in ver_match.group(1).split("."))

        def _ver_lt(row: Dict[str, Any]) -> bool:
            raw = str(row.get("model_tag") or "").lstrip("vV")
            nums = re.findall(r"\d+", raw)
            if not nums:
                return False
            cand = tuple(int(n) for n in nums[: len(target_tup)])
            return cand < target_tup

        matched_devices = [d for d in matched_devices if _ver_lt(d)]

    tool_context = {
        "fleet_summary": summary,
        "matched_devices": matched_devices,
        "recent_incidents": incidents[:5],
        "hard_examples_count": len(hard_examples),
    }

    slm_answer = _optional_slm_completion(question, json.dumps(tool_context, default=str))
    if slm_answer:
        answer_text = slm_answer
        engine = os.environ.get("SLM_MODEL", "qwen2.5:3b")
    else:
        lines = [
            f"Fleet Diagnostic Overview: {summary['online']}/{summary['total_devices']} nodes online "
            f"({summary['drifting_count']} drifting/warning).",
        ]
        if matched_devices:
            top = ", ".join(
                f"{d['id']} ({d.get('hw_class')}, status={d.get('status')}, model={d.get('model_name')}:{d.get('model_tag')}, KL={float(d.get('drift_score') or 0):.2f})"
                for d in matched_devices[:6]
            )
            lines.append(f"Matching nodes ({len(matched_devices)}): {top}.")
        else:
            lines.append("Matching nodes: 0 devices match the specified query filters.")
        if incidents:
            latest = incidents[0]
            lines.append(
                f"Latest rollback incident: {latest['device_id']} reverted {latest.get('model_name')} "
                f"({latest.get('from_tag')} -> {latest.get('to_tag')}) in {float(latest.get('rollback_ms') or 0):.1f}ms "
                f"due to `{latest.get('trigger_reason')}`."
            )
        lines.append(f"Active Learning queue: {len(hard_examples)} deduplicated hard-example sample(s) ready for export.")
        answer_text = "\n".join(lines)
        engine = "deterministic-sql-copilot"

    return {
        "answer": answer_text,
        "engine": engine,
        "tools_invoked": ["tool_fleet_summary", "tool_recent_incidents", "tool_hard_examples"],
        "data": tool_context,
    }
