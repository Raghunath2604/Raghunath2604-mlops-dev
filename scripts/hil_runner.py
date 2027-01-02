#!/usr/bin/env python3
"""Honest Hardware-in-the-Loop (HIL) cloud/rack benchmark runner (zero fabricated silicon numbers).

Probes real host hardware metadata (OS, arch, memory, peak SoC thermal zone via sysfs,
nvidia-smi, or vcgencmd when present), executes `compiler_worker.compile_artifact(..., benchmark_runs=N)`,
and enforces explicit pass/fail release gates (`--max-p95-ms`, `--max-temp-c`, `--min-cosine-sim`).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import compiler_worker  # noqa: E402


def _read_peak_temp_c() -> Optional[float]:
    temps: List[float] = []
    # Linux sysfs thermal zones
    for z in Path("/sys/class/thermal").glob("thermal_zone*/temp"):
        try:
            raw = int(z.read_text(encoding="utf-8").strip())
            temps.append(raw / 1000.0 if raw > 200 else float(raw))
        except Exception:
            continue
    # NVIDIA GPU temperature when nvidia-smi exists
    if shutil.which("nvidia-smi"):
        try:
            p = subprocess.run(
                ["nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader,nounits"],
                capture_output=True,
                text=True,
                timeout=3,
                check=False,
            )
            if p.returncode == 0:
                for line in p.stdout.splitlines():
                    line = line.strip()
                    if line:
                        temps.append(float(line))
        except Exception:
            pass
    # Raspberry Pi temperature when vcgencmd exists
    if shutil.which("vcgencmd"):
        try:
            p = subprocess.run(["vcgencmd", "measure_temp"], capture_output=True, text=True, timeout=3, check=False)
            if p.returncode == 0 and "=" in p.stdout:
                val = p.stdout.split("=", 1)[1].replace("'C", "").strip()
                temps.append(float(val))
        except Exception:
            pass
    return round(max(temps), 2) if temps else None


def evaluate_hil_gates(
    report: Dict[str, Any],
    peak_temp_c: Optional[float],
    max_p95_ms: Optional[float] = None,
    max_temp_c: Optional[float] = None,
    min_cosine_sim: Optional[float] = None,
) -> Dict[str, Any]:
    """Evaluate strict release gates against real measured benchmark metrics."""
    failures: List[str] = []
    bench = report.get("hil_benchmark") or {}
    if report.get("status") != "ok":
        failures.append(f"compile_status:{report.get('status')}")
    if max_p95_ms is not None and bench.get("p95_ms") is not None:
        if float(bench["p95_ms"]) > float(max_p95_ms):
            failures.append(f"p95_ms:{bench['p95_ms']}>{max_p95_ms}")
    if min_cosine_sim is not None and bench.get("cosine_similarity") is not None:
        if float(bench["cosine_similarity"]) < float(min_cosine_sim):
            failures.append(f"cosine_similarity:{bench['cosine_similarity']}<{min_cosine_sim}")
    if max_temp_c is not None and peak_temp_c is not None:
        if float(peak_temp_c) > float(max_temp_c):
            failures.append(f"temp_peak_c:{peak_temp_c}>{max_temp_c}")
    return {"passed": len(failures) == 0, "failures": failures}


def run_hil_job(
    model_path: Path,
    out_dir: Path,
    target: str,
    precision: str,
    runs: int,
    calib_npz: Optional[Path],
    max_p95_ms: Optional[float],
    max_temp_c: Optional[float],
    min_cosine_sim: Optional[float],
) -> tuple[int, Dict[str, Any]]:
    temp_before = _read_peak_temp_c()
    code, comp_report = compiler_worker.compile_artifact(
        model_path, out_dir, target, precision, benchmark_runs=runs, calib_npz=calib_npz
    )
    temp_after = _read_peak_temp_c()
    temps = [t for t in (temp_before, temp_after) if t is not None]
    peak_temp = max(temps) if temps else None

    gates = evaluate_hil_gates(comp_report, peak_temp, max_p95_ms, max_temp_c, min_cosine_sim)
    payload: Dict[str, Any] = {
        "schema_version": "1",
        "timestamp_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "host": {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "cpu_count": os.cpu_count(),
            "temp_before_c": temp_before,
            "temp_after_c": temp_after,
            "temp_peak_c": peak_temp,
        },
        "compile_report": comp_report,
        "gates": gates,
    }
    canon = json.dumps(payload, sort_keys=True).encode("utf-8")
    payload["report_sha256"] = hashlib.sha256(canon).hexdigest()

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "hil_report.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    if code != 0:
        return code, payload
    return (0 if gates["passed"] else 4), payload


def main() -> int:
    ap = argparse.ArgumentParser(description="Real Hardware-in-the-Loop (HIL) benchmark & gate runner")
    ap.add_argument("model", help="Path to input .onnx model")
    ap.add_argument("--out", default="./hil_out", help="Output directory for compiled artifact + hil_report.json")
    ap.add_argument("--target", default="onnx", choices=["onnx", "tensorrt", "hailo", "rknn"])
    ap.add_argument("--precision", default="fp32", choices=["fp32", "fp16", "int8"])
    ap.add_argument("--runs", type=int, default=20, help="Benchmark inference iterations")
    ap.add_argument("--calib-npz", default="", help="Optional calibration .npz input dict")
    ap.add_argument("--max-p95-ms", type=float, default=None)
    ap.add_argument("--max-temp-c", type=float, default=None)
    ap.add_argument("--min-cosine-sim", type=float, default=None)
    args = ap.parse_args()
    code, payload = run_hil_job(
        Path(args.model),
        Path(args.out),
        args.target,
        args.precision,
        args.runs,
        Path(args.calib_npz) if args.calib_npz else None,
        args.max_p95_ms,
        args.max_temp_c,
        args.min_cosine_sim,
    )
    print(json.dumps(payload, indent=2))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
