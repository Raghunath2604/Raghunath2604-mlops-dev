#!/usr/bin/env python3
"""Repeatable versioned SQL migration runner (up / down / status) with SHA-256 checksum tracking.

Works with PostgreSQL (DATABASE_URL) or SQLite (MLOPS_DB).
"""

from __future__ import annotations

import hashlib
import os
import re
import sqlite3
import sys
from pathlib import Path
from typing import List, Tuple

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "migrations"
_UP_RE = re.compile(r"^(\d+_[a-zA-Z0-9_]+)_up\.sql$")


def discover_migrations(mig_dir: Path = MIGRATIONS_DIR) -> List[Tuple[str, Path, Path]]:
    items = []
    if not mig_dir.exists():
        return items
    for p in sorted(mig_dir.iterdir()):
        m = _UP_RE.match(p.name)
        if not m:
            continue
        ver = m.group(1)
        down_p = mig_dir / f"{ver}_down.sql"
        items.append((ver, p, down_p))
    return items


def _ensure_table(conn, is_pg: bool) -> None:
    sql = (
        "CREATE TABLE IF NOT EXISTS schema_migrations ("
        "version TEXT PRIMARY KEY, "
        "checksum TEXT NOT NULL, "
        "applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
    )
    cur = conn.cursor()
    cur.execute(sql)
    if not is_pg:
        conn.commit()


def _connect(db_url: str = "", sqlite_path: str = ""):
    url = db_url or os.environ.get("DATABASE_URL", "")
    if url:
        import psycopg2
        conn = psycopg2.connect(url)
        conn.autocommit = True
        return conn, True
    path = sqlite_path or os.environ.get("MLOPS_DB", "mlops.db")
    conn = sqlite3.connect(path)
    return conn, False


def _checksum(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run_up(db_url: str = "", sqlite_path: str = "", mig_dir: Path = MIGRATIONS_DIR) -> List[str]:
    conn, is_pg = _connect(db_url, sqlite_path)
    applied_now: List[str] = []
    try:
        _ensure_table(conn, is_pg)
        cur = conn.cursor()
        cur.execute("SELECT version FROM schema_migrations")
        done = {r[0] for r in cur.fetchall()}
        for ver, up_p, _ in discover_migrations(mig_dir):
            if ver in done:
                continue
            sql = up_p.read_text(encoding="utf-8")
            if is_pg:
                cur.execute(sql)
                cur.execute("INSERT INTO schema_migrations (version, checksum) VALUES (%s, %s)", (ver, _checksum(up_p)))
            else:
                conn.executescript(sql)
                cur.execute("INSERT INTO schema_migrations (version, checksum) VALUES (?, ?)", (ver, _checksum(up_p)))
                conn.commit()
            applied_now.append(ver)
    finally:
        conn.close()
    return applied_now


def run_down(steps: int = 1, db_url: str = "", sqlite_path: str = "", mig_dir: Path = MIGRATIONS_DIR) -> List[str]:
    conn, is_pg = _connect(db_url, sqlite_path)
    reverted: List[str] = []
    try:
        _ensure_table(conn, is_pg)
        cur = conn.cursor()
        cur.execute("SELECT version FROM schema_migrations ORDER BY version DESC")
        applied = [r[0] for r in cur.fetchall()]
        mig_map = {ver: down_p for ver, _, down_p in discover_migrations(mig_dir)}
        for ver in applied[: max(1, int(steps))]:
            down_p = mig_map.get(ver)
            if not down_p or not down_p.exists():
                raise FileNotFoundError(f"Missing down-migration for {ver}")
            sql = down_p.read_text(encoding="utf-8")
            if is_pg:
                cur.execute(sql)
                cur.execute("DELETE FROM schema_migrations WHERE version = %s", (ver,))
            else:
                conn.executescript(sql)
                cur.execute("DELETE FROM schema_migrations WHERE version = ?", (ver,))
                conn.commit()
            reverted.append(ver)
    finally:
        conn.close()
    return reverted


def status(db_url: str = "", sqlite_path: str = "", mig_dir: Path = MIGRATIONS_DIR) -> dict:
    conn, is_pg = _connect(db_url, sqlite_path)
    try:
        _ensure_table(conn, is_pg)
        cur = conn.cursor()
        cur.execute("SELECT version, checksum FROM schema_migrations ORDER BY version ASC")
        applied = {r[0]: r[1] for r in cur.fetchall()}
        all_migs = [v for v, _, _ in discover_migrations(mig_dir)]
        pending = [v for v in all_migs if v not in applied]
        return {"applied": sorted(applied.keys()), "pending": pending, "total": len(all_migs)}
    finally:
        conn.close()


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    if cmd == "up":
        print("Applied:", run_up())
    elif cmd == "down":
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 1
        print("Reverted:", run_down(n))
    else:
        print(status())
