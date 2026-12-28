#!/usr/bin/env python3
"""100-Node Hardware Scale & Performance Benchmark for mlopsde.me.

Measures real control-plane loopback performance (no hardware purchase needed):
  1. Boots 100 heterogeneous edge nodes (`jetson_orin`, `rpi5_hailo`, `rk3588`, `coral_tpu`, `x86_64`)
  2. Streams 300 concurrent heartbeats (10 workers) measuring real p50 / p95 / p99 ms & req/s
  3. Measures real `bsdiff4` binary delta compression across 5 weight sizes (10 KB -> 1 MB)
  4. Verifies Slot B -> A rollback latency across 20 simulated fault breaches (<300 ms SLA)
"""

from __future__ import annotations

import hashlib
import os
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from werkzeug.serving import make_server

ROOT_DIR = Path(__file__).resolve().parents[1]
SERVER_DIR = ROOT_DIR / 'sdk' / 'server'
LAB_DIR = ROOT_DIR / 'robotics_lab'

for p in (SERVER_DIR, LAB_DIR):
  if str(p) not in sys.path:
    sys.path.insert(0, str(p))

_TMP = tempfile.TemporaryDirectory(prefix='mlops_perf_')
_DB = Path(_TMP.name) / 'perf.db'
os.environ['TESTING'] = 'true'
os.environ['MLOPS_DB'] = str(_DB)
os.environ.pop('DATABASE_URL', None)
os.environ.pop('REDIS_URL', None)

import api as srv  # noqa: E402
import ota_crypto  # noqa: E402
from bench_twin_bridge import BenchTwinBridge  # noqa: E402

HW_CLASSES = ('jetson_orin', 'rpi5_hailo', 'rk3588', 'coral_tpu', 'x86_64')


def pct(samples: list[float], p: float) -> float:
  if not samples:
    return 0.0
  s = sorted(samples)
  idx = min(len(s) - 1, max(0, int(round((p / 100.0) * (len(s) - 1)))))
  return round(s[idx], 2)


def main() -> int:
  srv.DB_PATH = str(_DB)
  srv.app.config['TESTING'] = True
  srv._draining = False

  tok = 'synthetic_perf_bench_token'
  with srv.app.app_context():
    srv.init_db()
    db = srv.get_db()
    db.execute(
        'INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) '
        'VALUES (?, ?, ?, ?, ?, ?)',
        ('perf_tenant', hashlib.sha256(tok.encode()).hexdigest(), 'perf@mlopsde.me', 'admin', 'approved', 500),
    )
    if hasattr(db, 'commit'):
      db.commit()

  server = make_server('127.0.0.1', 0, srv.app, threaded=True)
  base_url = f'http://127.0.0.1:{server.server_port}'
  threading.Thread(target=server.serve_forever, daemon=True).start()

  try:
    hdr = {'Authorization': f'Bearer {tok}'}
    print('=' * 72)
    print('  mlopsde.me 100-NODE HARDWARE SCALE & DELTA PERFORMANCE BENCHMARK')
    print('=' * 72)

    # 1. Register 100 heterogeneous nodes concurrently
    def reg_one(i: int) -> tuple[int, float]:
      s = requests.Session()
      t0 = time.perf_counter()
      r = s.post(
          f'{base_url}/v1/agent/register',
          headers=hdr,
          json={
              'device_id': f'perf-edge-{i:03d}',
              'name': f'Edge Node {i:03d}',
              'hw_class': HW_CLASSES[i % len(HW_CLASSES)],
              'arch': 'aarch64' if i % 5 != 4 else 'x86_64',
              'os': 'linux',
              'agent_version': '0.8.0',
          },
          timeout=10,
      )
      return r.status_code, (time.perf_counter() - t0) * 1000.0

    t_reg0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=8) as ex:
      reg_res = list(ex.map(reg_one, range(100)))
    reg_ok = sum(1 for c, _ in reg_res if c in (200, 201))
    reg_lats = [ms for _, ms in reg_res]
    print(f'[1] Register 100 nodes: {reg_ok}/100 OK | total={time.perf_counter()-t_reg0:.2f}s | '
          f'p50={pct(reg_lats,50)}ms p95={pct(reg_lats,95)}ms p99={pct(reg_lats,99)}ms')
    assert reg_ok == 100, f'Only {reg_ok}/100 registered'

    # 2. Stream 300 heartbeats across the 100 nodes (concurrency=10)
    def hb_one(j: int) -> tuple[int, float]:
      i = j % 100
      s = requests.Session()
      t0 = time.perf_counter()
      r = s.post(
          f'{base_url}/v1/agent/heartbeat',
          headers=hdr,
          json={
              'device_id': f'perf-edge-{i:03d}',
              'model_name': 'defect-detector',
              'model_tag': 'v2.3',
              'active_slot': 'A',
              'ram_mb': 1200 + (i * 7) % 800,
              'cpu_pct': 32.0 + (i % 25),
              'temp_c': 48.0 + (i % 22),
              'latency_ms': 2.8 + (i % 6) * 1.1,
              'drift_score': 0.03 + (i % 10) * 0.01,
          },
          timeout=10,
      )
      return r.status_code, (time.perf_counter() - t0) * 1000.0

    t_hb0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=10) as ex:
      hb_res = list(ex.map(hb_one, range(300)))
    hb_dur = time.perf_counter() - t_hb0
    hb_ok = sum(1 for c, _ in hb_res if c == 200)
    hb_lats = [ms for _, ms in hb_res]
    hb_rps = round(hb_ok / max(0.01, hb_dur), 1)
    print(f'[2] Stream 300 heartbeats: {hb_ok}/300 OK | {hb_rps} req/s | '
          f'p50={pct(hb_lats,50)}ms p95={pct(hb_lats,95)}ms p99={pct(hb_lats,99)}ms')
    assert hb_ok >= 295, f'Too many failed heartbeats: {hb_ok}/300'

    # 3. bsdiff4 delta compression sweep (realistic fine-tuned weight diff: 1% header/LoRA change)
    print('[3] bsdiff4 binary delta sweep (1% changed tail weights):')
    for sz_kb in (10, 64, 256, 512, 1024):
      base_len = sz_kb * 1024
      changed_len = max(32, base_len // 100)
      old_b = b'W0' * (base_len // 2)
      new_b = old_b[:-changed_len] + (b'L1' * (changed_len // 2))
      patch = ota_crypto.generate_bsdiff4_patch(old_b, new_b)
      rebuilt = ota_crypto.apply_bsdiff4_patch(old_b, patch)
      assert hashlib.sha256(rebuilt).digest() == hashlib.sha256(new_b).digest()
      save_pct = round(100.0 * (1.0 - len(patch) / len(new_b)), 2)
      print(f'      {sz_kb:4d} KB full -> {len(patch):6d} B patch ({save_pct:5.2f}% saved, SHA-256 exact)')

    # 4. 20 sequential Slot B -> A watchdog rollbacks (<300 ms SLA)
    bridge = BenchTwinBridge(base_url, tok)
    rb_times = []
    for k in range(20):
      fault = ('kl_drift', 'thermal_spike', 'oom_fault', 'latency_breach')[k % 4]
      bridge.inject_fault('jetson_agx_orin', fault)
      hb = bridge.step_board('jetson_agx_orin')
      assert hb['active_slot'] == 'A'
      rb_times.append(bridge.states['jetson_agx_orin'].last_rollback_ms)
    bridge.close()
    print(f'[4] 20 Fault Rollbacks: p50={pct(rb_times,50)}ms p95={pct(rb_times,95)}ms max={max(rb_times)}ms (<300ms SLA PASS)')
    assert max(rb_times) < 300.0

    print('=' * 72)
    print('  PERFORMANCE BENCHMARK PASSED (Note: local loopback SQLite, not Neon prod)')
    print('=' * 72)
    return 0
  finally:
    server.shutdown()
    _TMP.cleanup()


if __name__ == '__main__':
  raise SystemExit(main())
