#!/usr/bin/env python3
"""Multi-silicon compilation & delta-packaging matrix orchestrator (zero fabricated benchmarks).

Runs a single validated ONNX model across any subset of:
  `onnx`, `tensorrt`, `hailo`, `rknn`, `openvino`

- Reuses `scripts/compiler_worker.py` for `onnx`, `tensorrt`, `hailo`, `rknn`.
- Adds real `openvino` IR conversion via `ovc` / `openvino.convert_model` (fails closed
  with exit-3 `missing_toolchain` when not installed — never fabricates IR or FPS).
- When `--delta-from <prev_dir>` contains a matching previous target artifact, builds a
  real binary delta via `sdk/server/ota_crypto.pick_best_delta` (`BSDIFF40` or tensor delta)
  and records exact `patch_bytes`, `savings_pct`, and `patch_sha256`.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = Path(__file__).resolve().parent
SERVER_DIR = ROOT / "sdk" / "server"
for p in (SCRIPTS_DIR, SERVER_DIR):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

import compiler_worker  # noqa: E402
import model_safety  # noqa: E402
import ota_crypto  # noqa: E402

SUPPORTED_TARGETS = ("onnx", "tensorrt", "hailo", "rknn", "openvino")


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _compile_openvino(in_path: Path, out_dir: Path, precision: str) -> tuple[int, Dict[str, Any]]:
    t0 = time.perf_counter()
    raw = in_path.read_bytes()
    safety = model_safety.validate_model_artifact(in_path.name, raw)
    if not safety.get("safe"):
        return 2, {"status": "rejected", "code": safety.get("code", "UNSAFE_MODEL"), "error": safety.get("error")}

    out_dir.mkdir(parents=True, exist_ok=True)
    ovc = compiler_worker._find_bin("ovc")
    out_xml = out_dir / f"{in_path.stem}.{precision}.xml"
    if ovc:
        cmd = [ovc, str(in_path), "--output_model", str(out_xml)]
        if precision == "fp16":
            cmd.extend(["--compress_to_fp16", "True"])
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0 or not out_xml.is_file():
            return proc.returncode or 1, {
                "status": "compile_failed",
                "target": "openvino",
                "returncode": proc.returncode,
                "stderr_tail": proc.stderr[-1000:],
            }
        return 0, {
            "status": "ok",
            "execution_mode": "openvino_ovc",
            "target": "openvino",
            "precision": precision,
            "output_path": str(out_xml),
            "output_bytes": out_xml.stat().st_size,
            "output_sha256": _sha256_file(out_xml),
            "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    try:
        import openvino as ov  # type: ignore

        model = ov.convert_model(str(in_path))
        ov.save_model(model, str(out_xml), compress_to_fp16=(precision == "fp16"))
        return 0, {
            "status": "ok",
            "execution_mode": "openvino_python_api",
            "target": "openvino",
            "precision": precision,
            "output_path": str(out_xml),
            "output_bytes": out_xml.stat().st_size,
            "output_sha256": _sha256_file(out_xml),
            "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }
    except ImportError:
        return 3, {
            "status": "missing_toolchain",
            "target": "openvino",
            "required_package": "openvino",
            "required_binary": "ovc",
            "message": "Intel OpenVINO (`ovc` / `openvino`) is not installed in this runner.",
        }


def build_delta_for_target(prev_path: Path, new_path: Path, patch_dir: Path) -> Dict[str, Any]:
    """Build a real BSDIFF40 or tensor-aware delta between previous and compiled target artifacts."""
    old_bytes = prev_path.read_bytes()
    new_bytes = new_path.read_bytes()
    algo, patch_bytes = ota_crypto.pick_best_delta(old_bytes, new_bytes, filename=new_path.name)
    patch_dir.mkdir(parents=True, exist_ok=True)
    patch_path = patch_dir / f"{new_path.name}.{algo}.patch"
    patch_path.write_bytes(patch_bytes)
    savings = round((1.0 - (len(patch_bytes) / max(len(new_bytes), 1))) * 100.0, 2)
    return {
        "algorithm": algo,
        "prev_path": str(prev_path),
        "prev_bytes": len(old_bytes),
        "new_bytes": len(new_bytes),
        "patch_path": str(patch_path),
        "patch_bytes": len(patch_bytes),
        "patch_sha256": hashlib.sha256(patch_bytes).hexdigest(),
        "savings_pct": savings,
    }


def run_matrix(
    model_path: Path,
    out_dir: Path,
    targets: List[str],
    precision: str,
    benchmark_runs: int = 0,
    calib_npz: Optional[Path] = None,
    delta_from: Optional[Path] = None,
    strict: bool = False,
) -> tuple[int, Dict[str, Any]]:
    t0 = time.perf_counter()
    results: Dict[str, Any] = {}
    compiled_count = 0
    missing_count = 0
    failed_count = 0

    for target in targets:
        tgt = target.strip().lower()
        tgt_dir = out_dir / tgt
        if tgt not in SUPPORTED_TARGETS:
            results[tgt] = {"status": "error", "error": f"Unsupported target: {tgt}"}
            failed_count += 1
            continue

        if tgt == "openvino":
            code, rep = _compile_openvino(model_path, tgt_dir, precision)
        else:
            code, rep = compiler_worker.compile_artifact(
                model_path, tgt_dir, tgt, precision, benchmark_runs=benchmark_runs, calib_npz=calib_npz
            )

        if code == 0 and rep.get("status") == "ok":
            compiled_count += 1
            out_file = Path(str(rep.get("output_path", "")))
            if delta_from and out_file.is_file():
                prev_cand = delta_from / tgt / out_file.name
                if prev_cand.is_file():
                    rep["delta"] = build_delta_for_target(prev_cand, out_file, out_dir / "deltas" / tgt)
        elif rep.get("status") == "missing_toolchain":
            missing_count += 1
        else:
            failed_count += 1

        results[tgt] = rep

    manifest: Dict[str, Any] = {
        "schema_version": "1",
        "model": str(model_path),
        "precision": precision,
        "targets_requested": targets,
        "compiled_count": compiled_count,
        "missing_toolchain_count": missing_count,
        "failed_count": failed_count,
        "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "results": results,
    }
    canon = json.dumps(manifest, sort_keys=True).encode("utf-8")
    manifest["manifest_sha256"] = hashlib.sha256(canon).hexdigest()

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "matrix_report.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    if failed_count > 0:
        return 1, manifest
    if strict and missing_count > 0:
        return 3, manifest
    return 0, manifest


def main() -> int:
    ap = argparse.ArgumentParser(description="Multi-silicon compilation & delta matrix orchestrator")
    ap.add_argument("model", help="Path to input .onnx model")
    ap.add_argument("--out", default="./matrix_out", help="Output directory")
    ap.add_argument("--targets", default="onnx,tensorrt,hailo,rknn,openvino", help="Comma-separated target list")
    ap.add_argument("--precision", default="int8", choices=["fp32", "fp16", "int8"])
    ap.add_argument("--benchmark-runs", type=int, default=0)
    ap.add_argument("--calib-npz", default="")
    ap.add_argument("--delta-from", default="", help="Previous matrix output directory for real delta patching")
    ap.add_argument("--strict", action="store_true", help="Exit 3 if any target toolchain is missing")
    args = ap.parse_args()
    targets = [t.strip() for t in args.targets.split(",") if t.strip()]
    code, manifest = run_matrix(
        Path(args.model),
        Path(args.out),
        targets,
        args.precision,
        benchmark_runs=args.benchmark_runs,
        calib_npz=Path(args.calib_npz) if args.calib_npz else None,
        delta_from=Path(args.delta_from) if args.delta_from else None,
        strict=args.strict,
    )
    print(json.dumps(manifest, indent=2))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
