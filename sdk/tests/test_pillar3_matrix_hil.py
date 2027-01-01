"""Tests for Pillar 3 multi-silicon matrix, real delta packaging, and HIL release gates."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "scripts"
SERVER = ROOT / "sdk" / "server"
for p in (SCRIPTS, SERVER):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

import compiler_matrix  # noqa: E402
import hil_runner  # noqa: E402
import ota_crypto  # noqa: E402


def test_matrix_reports_missing_toolchains_honestly(tmp_path: Path, monkeypatch):
    # Ensure no vendor toolchains appear present during test.
    monkeypatch.setattr(compiler_matrix.compiler_worker, "_find_bin", lambda _name: None)
    model = tmp_path / "toy.onnx"
    # Minimal non-empty placeholder bytes; missing_toolchain triggers before compilation.
    model.write_bytes(b"\x08\x07\x12\x02ok" + b"\x00" * 64)

    code, manifest = compiler_matrix.run_matrix(
        model, tmp_path / "out", ["tensorrt", "hailo", "openvino"], "int8", strict=True
    )
    assert code == 3
    assert manifest["compiled_count"] == 0
    assert manifest["missing_toolchain_count"] == 3
    for tgt in ("tensorrt", "hailo", "openvino"):
        assert manifest["results"][tgt]["status"] == "missing_toolchain"
    assert (tmp_path / "out" / "matrix_report.json").is_file()


def test_matrix_real_bsdiff40_delta_roundtrip(tmp_path: Path):
    old_data = bytes([i % 251 for i in range(6000)])
    new_data = old_data[:3000] + bytes([42] * 32) + old_data[3032:]
    prev_file = tmp_path / "v1.onnx"
    new_file = tmp_path / "v2.onnx"
    prev_file.write_bytes(old_data)
    new_file.write_bytes(new_data)

    delta_info = compiler_matrix.build_delta_for_target(prev_file, new_file, tmp_path / "deltas")
    patch_bytes = Path(delta_info["patch_path"]).read_bytes()
    assert delta_info["savings_pct"] > 90.0
    if delta_info["algorithm"] == "bsdiff4":
        reconstructed = ota_crypto.apply_bsdiff4_patch(old_data, patch_bytes)
        assert reconstructed == new_data


def test_hil_gates_enforce_latency_temp_and_cosine():
    ok_rep = {"status": "ok", "hil_benchmark": {"p95_ms": 8.2, "cosine_similarity": 0.998}}
    assert hil_runner.evaluate_hil_gates(ok_rep, 61.0, max_p95_ms=10.0, max_temp_c=75.0, min_cosine_sim=0.99)["passed"]

    bad = hil_runner.evaluate_hil_gates(ok_rep, 82.0, max_p95_ms=5.0, max_temp_c=75.0, min_cosine_sim=0.999)
    assert not bad["passed"]
    assert any(f.startswith("p95_ms:") for f in bad["failures"])
    assert any(f.startswith("temp_peak_c:") for f in bad["failures"])
    assert any(f.startswith("cosine_similarity:") for f in bad["failures"])
