#!/usr/bin/env python3
"""Import device inventories exported from Balena (CSV/JSON) or Mender (JSON)
into mlopsde.me via POST /v1/devices.

Defaults to --dry-run so operators can verify the exact enrollment payload before
mutating a workspace. Never embeds credentials; reads MLOPS_API_KEY from env.
"""
import argparse
import csv
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Dict, List


def _map_hw_class(raw: str) -> str:
    s = (raw or "").strip().lower()
    if "orin" in s:
        return "jetson_orin"
    if "jetson" in s or "nano" in s or "xavier" in s:
        return "jetson_nano"
    if "raspberrypi5" in s or "rpi5" in s or "pi 5" in s or "cm5" in s:
        return "rpi5"
    if "raspberrypi4" in s or "rpi4" in s or "pi 4" in s or "cm4" in s:
        return "rpi4"
    if "rk3588" in s:
        return "rk3588"
    if "hailo" in s:
        return "hailo8"
    if "arm64" in s or "aarch64" in s:
        return "arm_custom"
    return "x86_64"


def parse_inventory(source: str, path: Path) -> List[Dict[str, str]]:
    records: List[Dict[str, str]] = []
    if path.suffix.lower() == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
    else:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            rows = raw.get("d") or raw.get("devices") or raw.get("items") or [raw]
        else:
            rows = raw

    for r in rows:
        if source == "balena":
            dev_id = str(r.get("uuid") or r.get("id") or r.get("device_id") or "").strip()
            name = str(r.get("device_name") or r.get("name") or dev_id).strip()
            hw = str(r.get("device_type") or r.get("hw_class") or "")
        else:  # mender
            identity = r.get("identity_data") if isinstance(r.get("identity_data"), dict) else {}
            attrs = r.get("attributes") if isinstance(r.get("attributes"), list) else []
            attr_map = {
                str(a.get("name", "")).lower(): str(a.get("value", ""))
                for a in attrs
                if isinstance(a, dict)
            }
            dev_id = str(r.get("id") or identity.get("mac") or r.get("device_id") or "").strip()
            name = str(attr_map.get("hostname") or r.get("name") or dev_id).strip()
            hw = str(attr_map.get("device_type") or attr_map.get("cpu_arch") or r.get("device_type") or "")

        if not dev_id:
            continue
        records.append({
            "id": dev_id[:64],
            "name": (name or dev_id)[:120],
            "hw_class": _map_hw_class(hw),
            "source_platform": source,
        })
    return records


def enroll_device(api_url: str, api_key: str, payload: Dict[str, str], timeout_s: int = 15) -> int:
    url = api_url.rstrip("/") + "/devices"
    req = urllib.request.Request(
        url,
        data=json.dumps({
            "id": payload["id"],
            "name": payload["name"],
            "hw_class": payload["hw_class"],
            "metadata": {"migrated_from": payload["source_platform"]},
        }).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "mlops-migrate/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            return int(resp.status)
    except urllib.error.HTTPError as e:
        return int(e.code)


def main() -> int:
    ap = argparse.ArgumentParser(description="Migrate Balena/Mender fleet inventory to mlopsde.me.")
    ap.add_argument("--source", choices=["balena", "mender"], required=True)
    ap.add_argument("--input", type=Path, required=True, help="Exported CSV or JSON inventory file")
    ap.add_argument("--api-url", default=os.environ.get("MLOPS_API_URL", "https://mlopsde.me/v1"))
    ap.add_argument("--apply", action="store_true", help="Actually POST devices (default is --dry-run)")
    args = ap.parse_args()

    if not args.input.exists():
        print(f"ERROR: input file not found: {args.input}", file=sys.stderr)
        return 1

    devices = parse_inventory(args.source, args.input)
    if not args.apply:
        print(json.dumps({"mode": "dry-run", "source": args.source, "count": len(devices), "sample": devices[:5]}, indent=2))
        print("Pass --apply with MLOPS_API_KEY exported to enroll these devices.")
        return 0

    api_key = os.environ.get("MLOPS_API_KEY", "").strip()
    if not api_key:
        print("ERROR: MLOPS_API_KEY env var is required with --apply.", file=sys.stderr)
        return 1

    ok = 0
    failed = 0
    for d in devices:
        status = enroll_device(args.api_url, api_key, d)
        if 200 <= status < 300:
            ok += 1
            print(f"[OK {status}] {d['id']} ({d['hw_class']})")
        else:
            failed += 1
            print(f"[FAIL {status}] {d['id']} ({d['hw_class']})", file=sys.stderr)
    print(f"Done: enrolled={ok} failed={failed}")
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
