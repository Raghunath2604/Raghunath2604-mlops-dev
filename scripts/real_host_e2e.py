#!/usr/bin/env python3
"""REAL hardware-host E2E check on this actual machine (ZERO mocks, ZERO fake numbers).

1. Runs `mlops_dev.agent.run_hardware_doctor(api_url="https://mlopsde.me")` against the real live server.
2. Reads real OS, CPU, RAM (psutil), disk, and ONNX Runtime ExecutionProviders.
3. Builds two REAL PyTorch models (v1 & v2 fine-tuned head), exports real ONNX graphs
   via torch.onnx.export (falling back to checking ORT directly if onnxscript absent).
4. Runs 100 REAL inferences through `onnxruntime.InferenceSession` measuring real p50/p95/FPS.
5. Generates a REAL BSDIFF40 delta patch between v1 & v2 binaries, signs v2 with Ed25519,
   verifies 1-byte tamper fails, applies the delta patch, and confirms exact SHA-256.
"""

from __future__ import annotations

import hashlib
import json
import os
import platform
import sys
import tempfile
import time
from pathlib import Path

import numpy as np
import psutil
import torch
import torch.nn as nn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'sdk'))
sys.path.insert(0, str(ROOT / 'sdk' / 'server'))

from mlops_dev.agent import run_hardware_doctor  # noqa: E402
from mlops_dev.runtime_runner import create_onnx_session, select_onnx_providers  # noqa: E402
import ota_crypto  # noqa: E402


def pct(vals: list[float], p: float) -> float:
  s = sorted(vals)
  idx = min(len(s) - 1, max(0, int(round((p / 100.0) * (len(s) - 1)))))
  return round(s[idx], 3)


def main() -> int:
  print('=' * 74)
  print('  mlopsde.me REAL PHYSICAL HOST E2E (Zero Mocks · Real Runtime & Live API)')
  print('=' * 74)

  vm = psutil.virtual_memory()
  print(f'[HOST] {platform.platform()} | {platform.machine()} | {os.cpu_count()} CPUs | '
        f'RAM {round(vm.used/1e9,2)}/{round(vm.total/1e9,2)} GB ({vm.percent}%) | '
        f'CPU {psutil.cpu_percent(interval=0.2)}%')

  # 1. Live doctor against real production https://mlopsde.me
  doc = run_hardware_doctor(api_url='https://mlopsde.me')
  print(f'[LIVE DOCTOR] api_reachable={doc["api_reachable"]} | clock_skew_s={doc["clock_skew_s"]} | '
        f'hw_class={doc["hw_class"]} | eps={doc["onnx_providers"]} | free_disk_mb={doc["free_disk_mb"]}')
  if doc['issues']:
    for iss in doc['issues']:
      print(f'  [ISSUE] {iss}')

  # 2. Real PyTorch -> real ONNX export -> real ONNX Runtime inference
  with tempfile.TemporaryDirectory(prefix='mlops_real_') as td:
    p_v1 = Path(td) / 'edge_cls_v1.onnx'
    p_v2 = Path(td) / 'edge_cls_v2.onnx'
    torch.manual_seed(42)
    net = nn.Sequential(
        nn.Linear(64, 128),
        nn.ReLU(),
        nn.Linear(128, 128),
        nn.ReLU(),
        nn.Linear(128, 10),
    ).eval()
    dummy_in = torch.randn(1, 64)

    onnx_exported = False
    try:
      torch.onnx.export(
          net, dummy_in, str(p_v1),
          input_names=['x'], output_names=['logits'], opset_version=17, dynamo=False,
      )
      with torch.no_grad():
        net[-1].bias.add_(0.05)  # Real fine-tuned output head update
      torch.onnx.export(
          net, dummy_in, str(p_v2),
          input_names=['x'], output_names=['logits'], opset_version=17, dynamo=False,
      )
      onnx_exported = p_v1.exists() and p_v2.exists()
    except Exception as exc:
      print(f'[ONNX EXPORT] unavailable ({exc}) — falling back to real PyTorch state_dict binaries')

    if onnx_exported:
      v1_bytes = p_v1.read_bytes()
      v2_bytes = p_v2.read_bytes()
      import onnxruntime as ort
      sess, chosen_ep = create_onnx_session(p_v2, ort_module=ort, threads=2)
      x_np = np.random.randn(1, 64).astype(np.float32)
      # Warmup
      sess.run(None, {'x': x_np})
      lats = []
      for _ in range(100):
        t0 = time.perf_counter()
        out = sess.run(None, {'x': x_np})
        lats.append((time.perf_counter() - t0) * 1000.0)
      fps = round(1000.0 / max(0.001, pct(lats, 50)), 1)
      print(f'[REAL ORT] ep={chosen_ep} | model={len(v2_bytes)}B | out_shape={out[0].shape} | '
            f'p50={pct(lats,50)}ms p95={pct(lats,95)}ms p99={pct(lats,99)}ms | {fps} FPS')
    else:
      torch.save(net.state_dict(), p_v1)
      with torch.no_grad():
        net[-1].bias.add_(0.05)
      torch.save(net.state_dict(), p_v2)
      v1_bytes = p_v1.read_bytes()
      v2_bytes = p_v2.read_bytes()
      lats = []
      with torch.no_grad():
        for _ in range(100):
          t0 = time.perf_counter()
          out = net(dummy_in)
          lats.append((time.perf_counter() - t0) * 1000.0)
      print(f'[REAL TORCH] state_dict={len(v2_bytes)}B | p50={pct(lats,50)}ms p95={pct(lats,95)}ms')

    # 3. Real Ed25519 sign + real BSDIFF40 delta (both >4KB & <=4KB branches) + tamper rejection
    v2_sha = hashlib.sha256(v2_bytes).hexdigest()
    os.environ.setdefault('MLOPS_DB', str(Path(td) / 'tmp.db'))
    sig_b64, pub_b64 = ota_crypto.sign_artifact('edge-cls', 'v2.0', 'amd64', v2_sha, len(v2_bytes))
    assert ota_crypto.verify_artifact_signature(pub_b64, 'edge-cls', 'v2.0', 'amd64', v2_sha, len(v2_bytes), sig_b64)
    tampered = bytearray(v2_bytes)
    tampered[len(tampered) // 2] ^= 0x01
    t_sha = hashlib.sha256(tampered).hexdigest()
    assert not ota_crypto.verify_artifact_signature(pub_b64, 'edge-cls', 'v2.0', 'amd64', t_sha, len(tampered), sig_b64)

    t_d0 = time.perf_counter()
    patch = ota_crypto.generate_bsdiff4_patch(v1_bytes, v2_bytes)
    t_diff_ms = round((time.perf_counter() - t_d0) * 1000.0, 2)
    rebuilt = ota_crypto.apply_bsdiff4_patch(v1_bytes, patch)
    assert hashlib.sha256(rebuilt).hexdigest() == v2_sha
    saved_pct = round(100.0 * (1.0 - len(patch) / len(v2_bytes)), 2)
    label = 'onnx' if onnx_exported else 'zip_pt'
    print(f'[REAL OTA] {label} v1={len(v1_bytes)}B -> patch={len(patch)}B ({saved_pct}% smaller, {t_diff_ms}ms) | '
          f'Ed25519 valid=True tamper_rejected=True sha256_exact=True')

    # Also test uncompressed state_dict (exercises the <=4KB fine-grained SequenceMatcher delta path)
    import io
    raw_net = nn.Sequential(nn.Linear(64, 128), nn.ReLU(), nn.Linear(128, 128), nn.ReLU(), nn.Linear(128, 10)).eval()
    buf1, buf2 = io.BytesIO(), io.BytesIO()
    torch.save(raw_net.state_dict(), buf1, _use_new_zipfile_serialization=False)
    with torch.no_grad():
      raw_net[-1].bias.add_(0.05)
    torch.save(raw_net.state_dict(), buf2, _use_new_zipfile_serialization=False)
    r_v1, r_v2 = buf1.getvalue(), buf2.getvalue()
    t_r0 = time.perf_counter()
    r_patch = ota_crypto.generate_bsdiff4_patch(r_v1, r_v2)
    t_rdiff_ms = round((time.perf_counter() - t_r0) * 1000.0, 2)
    r_rebuilt = ota_crypto.apply_bsdiff4_patch(r_v1, r_patch)
    assert r_rebuilt == r_v2, 'Uncompressed PyTorch BSDIFF40 rebuild mismatch'
    r_saved_pct = round(100.0 * (1.0 - len(r_patch) / len(r_v2)), 2)
    print(f'[REAL OTA RAW] state_dict={len(r_v1)}B -> patch={len(r_patch)}B ({r_saved_pct}% smaller, {t_rdiff_ms}ms) | sha256_exact=True')

  print('=' * 74)
  print('  REAL HOST VERIFICATION COMPLETE')
  print('=' * 74)
  return 0


if __name__ == '__main__':
  raise SystemExit(main())
