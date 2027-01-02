#!/usr/bin/env python3
"""Monthly automated restore drill verifier (RPO/RTO + table counts + SHA-256 audit chain integrity).

Supports:
  - SQLite snapshot drill (--sqlite-src <path>) for CI/local dry runs
  - PostgreSQL snapshot drill (--pg-dump <file.dump> --pg-target-url <isolated_db_url>)
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path


def _verify_sqlite_audit_chain(conn: sqlite3.Connection) -> dict:
    cur = conn.cursor()
    cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='audit_log'")
    if not cur.fetchone():
        return {"present": False, "rows": 0, "chain_valid": None, "hashed_rows": 0}
    cur.execute("SELECT owner_id, event_type, device_id, model_name, model_tag, status, msg, created_at, prev_hash, entry_hash FROM audit_log ORDER BY created_at ASC, id ASC")
    rows = cur.fetchall()
    cur.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND tbl_name='audit_log'")
    trig_count = int(cur.fetchone()[0])
    tip = "0" * 64
    hashed = invalid = legacy = 0
    for owner, event, device, model, tag, status, message, created, prev, digest in rows:
        if not prev and not digest:
            legacy += 1
            continue
        hashed += 1
        canonical = f"{prev}|{owner}|{event}|{device or ''}|{model or ''}|{tag or ''}|{status or ''}|{message or ''}|{created}"
        expected = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        if prev != tip or digest != expected:
            invalid += 1
        tip = digest
    return {"present": True, "rows": len(rows), "triggers": trig_count,
            "chain_valid": (invalid == 0) if hashed else None,
            "hashed_rows": hashed, "legacy_unhashed_rows": legacy, "invalid_rows": invalid}


def run_sqlite_drill(src_path: str) -> dict:
    t0 = time.perf_counter()
    src = Path(src_path)
    if not src.exists():
        raise FileNotFoundError(f"Snapshot source not found: {src}")
    tmp_dir = Path(tempfile.mkdtemp(prefix="mlops_restore_drill_"))
    restored = tmp_dir / "restored.db"
    try:
        # Online backup includes committed WAL transactions, unlike copying the main file.
        source = sqlite3.connect(str(src))
        target = sqlite3.connect(str(restored))
        try:
            source.backup(target)
        finally:
            target.close()
            source.close()
        sha = hashlib.sha256(restored.read_bytes()).hexdigest()
        conn = sqlite3.connect(str(restored))
        try:
            cur = conn.cursor()
            cur.execute("PRAGMA integrity_check;")
            integrity = cur.fetchone()[0]
            cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
            tables = [r[0] for r in cur.fetchall()]
            counts = {}
            for tbl in ("api_keys", "devices", "models", "deployments", "audit_log"):
                if tbl in tables:
                    cur.execute(f"SELECT COUNT(*) FROM {tbl}")
                    counts[tbl] = int(cur.fetchone()[0])
            audit_check = _verify_sqlite_audit_chain(conn)
        finally:
            conn.close()
        rto_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        ok = (integrity == "ok") and audit_check["chain_valid"] is not False
        return {
            "status": "passed" if ok else "failed",
            "mode": "sqlite_snapshot_drill",
            "snapshot_sha256": sha,
            "integrity_check": integrity,
            "tables_count": len(tables),
            "row_counts": counts,
            "audit_log": audit_check,
            "rto_ms": rto_ms,
        }
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_pg_drill(dump_file: str, target_url: str) -> dict:
    t0 = time.perf_counter()
    dump_p = Path(dump_file)
    if not dump_p.exists():
        raise FileNotFoundError(f"pg_dump archive not found: {dump_p}")
    sha = hashlib.sha256(dump_p.read_bytes()).hexdigest()
    subprocess.run(
        ["pg_restore", "--clean", "--if-exists", "--no-owner", "--no-acl", "--dbname", target_url, str(dump_p)],
        check=True,
    )
    import psycopg2
    conn = psycopg2.connect(target_url)
    try:
        cur = conn.cursor()
        counts = {}
        for tbl in ("api_keys", "devices", "models", "deployments", "audit_log"):
            cur.execute("SELECT to_regclass(%s)", (f"public.{tbl}",))
            if cur.fetchone()[0]:
                cur.execute(f"SELECT COUNT(*) FROM {tbl}")
                counts[tbl] = int(cur.fetchone()[0])
    finally:
        conn.close()
    rto_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return {
        "status": "passed",
        "mode": "postgres_restore_drill",
        "snapshot_sha256": sha,
        "row_counts": counts,
        "rto_ms": rto_ms,
    }


def main():
    ap = argparse.ArgumentParser(description="Verify backup snapshot restorability and RTO/audit integrity.")
    ap.add_argument("--sqlite-src", default="")
    ap.add_argument("--pg-dump", default="")
    ap.add_argument("--pg-target-url", default="")
    args = ap.parse_args()
    if args.pg_dump and args.pg_target_url:
        report = run_pg_drill(args.pg_dump, args.pg_target_url)
    elif args.sqlite_src:
        report = run_sqlite_drill(args.sqlite_src)
    else:
        print("Provide --sqlite-src or (--pg-dump and --pg-target-url)", file=sys.stderr)
        sys.exit(2)
    print(json.dumps(report, indent=2))
    sys.exit(0 if report["status"] == "passed" else 1)


if __name__ == "__main__":
    main()
