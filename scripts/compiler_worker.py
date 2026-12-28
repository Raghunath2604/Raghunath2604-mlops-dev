#!/usr/bin/env python3
"""Real sandboxed edge model compiler worker (zero mock outputs, zero fake latencies).

1. Validates artifact safety via `model_safety.validate_model_artifact` (blocks .pkl,
   malicious pickle opcodes, unsafe ONNX ops, and external-data path traversal).
2. For `--target onnx`: runs real `onnx.checker.check_model` and (for `--precision int8`)
   real `onnxruntime.quantization.quantize_dynamic` (QInt8/QUInt8), emitting real SHA-256
   + byte size + operator count.
3. For vendor targets (`tensorrt`, `hailo`, `rknn`): probes `/opt/toolchain` and `PATH`
   for the real licensed vendor binary (`trtexec`, `hailo`, or `rknn_toolkit2` Python API).
   Executes it when present; otherwise exits 3 with an honest JSON missing-toolchain error.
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
from typing import Any, Dict

ROOT = Path(__file__).resolve().parents[1]
for candidate in (Path("/work"), ROOT / "sdk" / "server"):
    if (candidate / "model_safety.py").exists() and str(candidate) not in sys.path:
        sys.path.insert(0, str(candidate))

import model_safety  # noqa: E402


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _find_bin(name: str) -> str | None:
    for prefix in ("/opt/toolchain/bin", "/opt/toolchain", "/usr/src/tensorrt/bin"):
        cand = Path(prefix) / name
        if cand.is_file() and os.access(cand, os.X_OK):
            return str(cand)
    return shutil.which(name)


def compile_artifact(in_path: Path, out_dir: Path, target: str, precision: str) -> tuple[int, Dict[str, Any]]:
    t0 = time.perf_counter()
    if not in_path.is_file():
        return 2, {"status": "error", "code": "INPUT_NOT_FOUND", "error": f"Input model not found: {in_path}"}

    raw = in_path.read_bytes()
    safety = model_safety.validate_model_artifact(in_path.name, raw)
    if not safety.get("safe"):
        return 2, {"status": "rejected", "code": safety.get("code", "UNSAFE_MODEL"), "error": safety.get("error")}

    out_dir.mkdir(parents=True, exist_ok=True)
    target = target.strip().lower()
    precision = precision.strip().lower()
    in_sha = _sha256_file(in_path)

    if target == "onnx":
        import onnx  # type: ignore

        model = onnx.load(str(in_path))
        onnx.checker.check_model(model)
        op_count = len(model.graph.node)
        out_path = out_dir / f"{in_path.stem}.{precision}.onnx"
        if precision == "int8":
            from onnxruntime.quantization import QuantType, quantize_dynamic  # type: ignore

            quantize_dynamic(
                model_input=str(in_path),
                model_output=str(out_path),
                weight_type=QuantType.QInt8,
            )
            mode = "onnxruntime_quantize_dynamic_qint8"
        else:
            shutil.copy2(in_path, out_path)
            mode = "onnx_validated_passthrough"

        return 0, {
            "status": "ok",
            "execution_mode": mode,
            "target": target,
            "precision": precision,
            "input_bytes": len(raw),
            "input_sha256": in_sha,
            "output_path": str(out_path),
            "output_bytes": out_path.stat().st_size,
            "output_sha256": _sha256_file(out_path),
            "op_count": op_count,
            "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    if target == "tensorrt":
        trtexec = _find_bin("trtexec")
        if not trtexec:
            return 3, {
                "status": "missing_toolchain",
                "target": target,
                "required_binary": "trtexec",
                "expected_mount": "/opt/toolchain/bin/trtexec",
                "message": "NVIDIA TensorRT `trtexec` is not installed in this runner.",
            }
        out_path = out_dir / f"{in_path.stem}.{precision}.engine"
        cmd = [trtexec, f"--onnx={in_path}", f"--saveEngine={out_path}"]
        if precision == "fp16":
            cmd.append("--fp16")
        elif precision == "int8":
            cmd.append("--int8")
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0 or not out_path.is_file():
            return proc.returncode or 1, {
                "status": "compile_failed",
                "target": target,
                "returncode": proc.returncode,
                "stderr_tail": proc.stderr[-1000:],
            }
        return 0, {
            "status": "ok",
            "execution_mode": "tensorrt_trtexec",
            "target": target,
            "precision": precision,
            "output_path": str(out_path),
            "output_bytes": out_path.stat().st_size,
            "output_sha256": _sha256_file(out_path),
            "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    if target == "hailo":
        hailo = _find_bin("hailo")
        if not hailo:
            return 3, {
                "status": "missing_toolchain",
                "target": target,
                "required_binary": "hailo",
                "expected_mount": "/opt/toolchain/bin/hailo",
                "message": "Hailo Dataflow Compiler (`hailo`) is not installed in this runner.",
            }
        har_path = out_dir / f"{in_path.stem}.har"
        cmd = [hailo, "parser", "onnx", str(in_path), "--har-path", str(har_path)]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0 or not har_path.is_file():
            return proc.returncode or 1, {
                "status": "compile_failed",
                "target": target,
                "returncode": proc.returncode,
                "stderr_tail": proc.stderr[-1000:],
            }
        return 0, {
            "status": "ok",
            "execution_mode": "hailo_dfc_parser",
            "target": target,
            "output_path": str(har_path),
            "output_bytes": har_path.stat().st_size,
            "output_sha256": _sha256_file(har_path),
            "note": "HAR parsed; run `hailo optimize` + `hailo compiler` with a calibration set to emit final HEF.",
            "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    if target == "rknn":
        try:
            from rknn.api import RKNN  # type: ignore
        except ImportError:
            return 3, {
                "status": "missing_toolchain",
                "target": target,
                "required_package": "rknn-toolkit2",
                "message": "Rockchip `rknn-toolkit2` is not installed in this runner.",
            }
        out_path = out_dir / f"{in_path.stem}.{precision}.rknn"
        rknn = RKNN(verbose=False)
        try:
            rknn.config(target_platform="rk3588")
            rc = rknn.load_onnx(model=str(in_path))
            if rc != 0:
                return 1, {"status": "compile_failed", "target": target, "stage": "load_onnx", "rc": rc}
            rc = rknn.build(do_quantization=(precision == "int8"))
            if rc != 0:
                return 1, {"status": "compile_failed", "target": target, "stage": "build", "rc": rc}
            rc = rknn.export_rknn(str(out_path))
            if rc != 0:
                return 1, {"status": "compile_failed", "target": target, "stage": "export_rknn", "rc": rc}
        finally:
            rknn.release()
        return 0, {
            "status": "ok",
            "execution_mode": "rknn_toolkit2",
            "target": target,
            "precision": precision,
            "output_path": str(out_path),
            "output_bytes": out_path.stat().st_size,
            "output_sha256": _sha256_file(out_path),
            "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    return 2, {"status": "error", "code": "UNSUPPORTED_TARGET", "error": f"Unsupported target '{target}' (onnx, tensorrt, hailo, rknn)."}


def main() -> int:
    ap = argparse.ArgumentParser(description="Real sandboxed edge model compiler worker")
    ap.add_argument("model", help="Path to input .onnx model")
    ap.add_argument("--out", default="/out", help="Output directory")
    ap.add_argument("--target", default="onnx", choices=["onnx", "tensorrt", "hailo", "rknn"])
    ap.add_argument("--precision", default="fp32", choices=["fp32", "fp16", "int8"])
    args = ap.parse_args()
    code, report = compile_artifact(Path(args.model), Path(args.out), args.target, args.precision)
    print(json.dumps(report, indent=2))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
