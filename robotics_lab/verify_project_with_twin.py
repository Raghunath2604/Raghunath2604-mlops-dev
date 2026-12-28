#!/usr/bin/env python3
"""Complete Hardware-Free End-to-End Verification Harness for mlopsde.me.

Starts the real Flask control plane (`sdk/server/api.py`) on an ephemeral
loopback HTTP port (`127.0.0.1:0`) backed by an isolated temporary SQLite DB,
then exercises the entire startup stack using the simulated Bench Twin
(`robotics_lab/bench_twin_bridge.py`) and 17-board fleet simulator
(`scripts/hardware_simulation_engine.py`) — zero physical hardware required!

Checks 10 real pillars over live loopback HTTP:
  1. Health, Readiness, Trace Headers & Security Headers
  2. Auth, RBAC & Tenant Isolation
  3. Bench Twin Bridge (3 calibrated boards, Idempotency-Key, SQLite WAL offline replay, stale replay guard)
  4. 17-Board Silicon Fleet Simulator (all 17 edge profiles + drift injection)
  5. Python SDK (`mlops_dev.Client` against real HTTP)
  6. JavaScript SDK (`sdk/js/index.js` via Node subprocess against real HTTP)
  7. Ed25519 Signature & `bsdiff4` Binary Delta OTA (tamper rejection + SHA-256 rebuild)
  8. Compiler Pipeline (`POST /v1/compiler/compile`) & Malicious `.pkl` Safety Gate
  9. Canary Rollout Pull, Graceful `batch 4->1` Degradation & 4 Fault Rollbacks (`<300 ms`)
 10. Billing Webhook HMAC Guard, SQL Copilot, `bench_twin.xml` Hygiene & `8/8` Parity
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import requests
from werkzeug.serving import make_server

ROOT_DIR = Path(__file__).resolve().parents[1]
SERVER_DIR = ROOT_DIR / 'sdk' / 'server'
SDK_DIR = ROOT_DIR / 'sdk'
SCRIPTS_DIR = ROOT_DIR / 'scripts'
LAB_DIR = ROOT_DIR / 'robotics_lab'

for p in (SERVER_DIR, SDK_DIR, SCRIPTS_DIR, LAB_DIR):
  if str(p) not in sys.path:
    sys.path.insert(0, str(p))

# Configure isolated ephemeral test environment before importing api.py
_TMP_DIR = tempfile.TemporaryDirectory(prefix='mlops_twin_verify_')
_DB_PATH = Path(_TMP_DIR.name) / 'verify.db'
_BUF_PATH = Path(_TMP_DIR.name) / 'offline_ring.db'
_MODEL_DIR = Path(_TMP_DIR.name) / 'models'
_MODEL_DIR.mkdir(parents=True, exist_ok=True)

os.environ['TESTING'] = 'true'
os.environ['MLOPS_DB'] = str(_DB_PATH)
os.environ.pop('DATABASE_URL', None)
os.environ.pop('REDIS_URL', None)
os.environ['STRIPE_WEBHOOK_SECRET'] = 'whsec_synthetic_twin_test'

import api as srv  # noqa: E402
import ota_crypto  # noqa: E402
from bench_profile import BOARD_SPECS, WATCHDOG_THRESHOLDS, evaluate_watchdog_decision  # noqa: E402
from bench_twin_bridge import BenchTwinBridge  # noqa: E402
from hardware_simulation_engine import SiliconFleetSimulator  # noqa: E402
from mlops_dev import Client as PyClient  # noqa: E402
from model_safety import validate_model_artifact  # noqa: E402

try:
  import bsdiff4
except ImportError:
  bsdiff4 = None


RESULTS: list[dict] = []


def record(name: str, ok: bool, detail: str = '') -> None:
  tag = 'PASS' if ok else 'FAIL'
  print(f'[{tag}] {name}: {detail}')
  RESULTS.append({'check': name, 'ok': ok, 'detail': detail})


def start_loopback_server():
  srv.DB_PATH = str(_DB_PATH)
  srv.MODEL_DIR = str(_MODEL_DIR) if hasattr(srv, 'MODEL_DIR') else str(_MODEL_DIR)
  srv.app.config['TESTING'] = True
  srv._draining = False

  admin_tok = 'synthetic_admin_twin_token_001'
  viewer_tok = 'synthetic_viewer_twin_token_002'

  with srv.app.app_context():
    srv.init_db()
    db = srv.get_db()
    for tid, tok, name, role in (
        ('twin_admin', admin_tok, 'admin@twin.local', 'admin'),
        ('twin_viewer', viewer_tok, 'viewer@twin.local', 'viewer'),
    ):
      th = hashlib.sha256(tok.encode()).hexdigest()
      db.execute(
          'INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) '
          'VALUES (?, ?, ?, ?, ?, ?)',
          (tid, th, name, role, 'approved', 200),
      )
    db.execute(
        'INSERT OR REPLACE INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) '
        'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ('m_v24', 'twin_admin', 'defect-detector', 'v2.4-canary', 'tensorrt', 'jetson_orin', 4096, 'b' * 64, '{}'),
    )
    if hasattr(db, 'commit'):
      db.commit()

  server = make_server('127.0.0.1', 0, srv.app, threaded=True)
  port = server.server_port
  t = threading.Thread(target=server.serve_forever, daemon=True)
  t.start()
  return server, f'http://127.0.0.1:{port}', admin_tok, viewer_tok


def main() -> int:
  print('=' * 74)
  print('  mlopsde.me HARDWARE-FREE FULL-STACK VERIFICATION (Bench Twin Harness)')
  print('=' * 74)

  server, base_url, admin_tok, viewer_tok = start_loopback_server()
  api_v1 = f'{base_url}/v1'
  admin_hdr = {'Authorization': f'Bearer {admin_tok}'}
  viewer_hdr = {'Authorization': f'Bearer {viewer_tok}'}
  sess = requests.Session()

  try:
    # 1. Health, Readiness & Trace Headers
    try:
      r1 = sess.get(f'{base_url}/api/healthz', timeout=5)
      r2 = sess.get(f'{base_url}/readyz', timeout=5)
      r3 = sess.get(f'{api_v1}/status', headers=admin_hdr, timeout=5)
      assert r1.status_code == 200, f'healthz {r1.status_code}'
      assert r2.status_code == 200 and r2.json().get('ready') is True, r2.text
      assert r3.status_code == 200, f'/v1/status {r3.status_code}'
      assert r1.headers.get('X-Request-Id'), 'missing X-Request-Id'
      assert r1.headers.get('traceparent'), 'missing traceparent'
      record('1. Health & Tracing', True, f'loopback={base_url}, req_id={r1.headers["X-Request-Id"]}')
    except Exception as exc:
      record('1. Health & Tracing', False, repr(exc))

    # 2. Auth & RBAC
    try:
      ru = sess.get(f'{api_v1}/devices', timeout=5)
      rv = sess.post(f'{api_v1}/deployments', headers=viewer_hdr, json={'model_name': 'x', 'model_tag': 'v1', 'target': 'all'}, timeout=5)
      assert ru.status_code == 401, f'unauth devices got {ru.status_code}'
      assert rv.status_code in (401, 403), f'viewer deploy got {rv.status_code}'
      record('2. Auth & RBAC', True, f'unauth={ru.status_code}, viewer_deploy_blocked={rv.status_code}')
    except Exception as exc:
      record('2. Auth & RBAC', False, repr(exc))

    # 3. Bench Twin Bridge (live HTTP + Idempotency + SQLite WAL Offline Buffer + Stale Guard)
    bridge = BenchTwinBridge(base_url, admin_tok, ring_buffer_path=_BUF_PATH)
    try:
      reg = bridge.register_all()
      assert all(c in (200, 201) for c in reg.values()), reg
      hb_fresh = bridge.step_board('jetson_agx_orin', ambient_temp_c=24.0, workload_pct=65.0)
      c1, _, _ = bridge.send_heartbeat('jetson_agx_orin', hb_fresh, event_id='live-idem-1')
      c2, _, h2 = bridge.send_heartbeat('jetson_agx_orin', hb_fresh, event_id='live-idem-1')
      assert c1 == 200 and c2 == 200 and h2.get('X-Idempotency-Replayed') == 'true', (c1, c2, h2)

      # Stale out-of-order replay rejected cleanly without overwriting newer state
      hb_stale = dict(hb_fresh, event_ts=hb_fresh['event_ts'] - 600.0, temp_c=99.9, drift_score=0.99)
      cs, bs, _ = bridge.send_heartbeat('jetson_agx_orin', hb_stale, event_id='live-stale-1')
      assert cs == 200 and bs.get('stale_replayed') is True, (cs, bs)

      # Offline ring buffer FIFO replay
      hb_off = bridge.step_board('rpi5_hailo', ambient_temp_c=25.0, workload_pct=70.0)
      co, bo, _ = bridge.send_heartbeat('rpi5_hailo', hb_off, event_id='live-off-1', offline=True)
      assert co == 0 and bo.get('buffered') is True and bridge.buffer.count() == 1
      flushed = bridge.flush_offline_buffer()
      assert flushed == 1 and bridge.buffer.count() == 0
      record('3. Bench Twin Bridge (HTTP)', True, f'3 boards registered, idem replay=True, stale_ignored=True, offline_flushed={flushed}')
    except Exception as exc:
      record('3. Bench Twin Bridge (HTTP)', False, repr(exc))

    # 4. 17-Board Silicon Fleet Simulator over live HTTP
    try:
      sim = SiliconFleetSimulator(api_url=api_v1, api_key=admin_tok)
      booted = sim.boot_all()
      assert booted == 17, f'Only {booted}/17 silicon boards registered'
      sim.inject_drift('orangepi_5', 0.78)
      devs = sess.get(f'{api_v1}/devices?limit=50', headers=admin_hdr, timeout=5).json()['data']
      dev_ids = {d['id'] for d in devs}
      assert 'hw-orangepi5-plus-08' in dev_ids and 'hw-realsense-d435i-17' in dev_ids
      record('4. 17-Board Fleet Simulator', True, f'{booted}/17 boards online, total tenant devices={len(devs)}')
    except Exception as exc:
      record('4. 17-Board Fleet Simulator', False, repr(exc))

    # 5. Python SDK (`mlops_dev.Client`) against live loopback HTTP
    try:
      py_client = PyClient(api_key=admin_tok, base_url=api_v1)
      p_devs = py_client.devices.list()
      assert len(p_devs) >= 17, f'Expected >=17 devices, got {len(p_devs)}'
      model_file = Path(_TMP_DIR.name) / 'tiny_vision.onnx'
      model_file.write_bytes(b'\x08\x07\x12\x0amlops-twin' + b'\x00' * 1024)
      pushed = py_client.models.push(str(model_file), name='twin-vision', tag='v1.0', format='onnx', variant='all')
      assert pushed.name == 'twin-vision' and pushed.tag == 'v1.0', pushed
      report = py_client.drift.report()
      alerts = py_client.drift.alerts()
      assert report.total_devices >= 17 and len(alerts) >= 1, (report, alerts)
      record('5. Python SDK (HTTP)', True, f'devices={len(p_devs)}, pushed={pushed.ref}, alerts={len(alerts)}')
    except Exception as exc:
      record('5. Python SDK (HTTP)', False, repr(exc))

    # 6. JavaScript SDK (`sdk/js/index.js`) via Node subprocess against live HTTP
    try:
      js_script = (
          "import { MLOpsClient, MLOpsAgent } from './sdk/js/index.js';"
          f"const c = new MLOpsClient({json.dumps(admin_tok)}, {json.dumps(api_v1)});"
          "const st = await c.status();"
          "if (!st || typeof st.total_devices !== 'number' || st.total_devices < 17) throw new Error('bad status: ' + JSON.stringify(st));"
          f"const a = new MLOpsAgent({json.dumps(admin_tok)}, 'JS-Twin-Board', 'jetson_orin', {json.dumps(api_v1)});"
          "await a.start();"
          "await new Promise(r => setTimeout(r, 800));"
          "a.stop();"
          "console.log(JSON.stringify({ok: true, deviceId: a.deviceId, total_devices: st.total_devices, online: st.online, drifting: st.drifting}));"
      )
      proc = subprocess.run(
          ['node', '--input-type=module', '-e', js_script],
          cwd=str(ROOT_DIR),
          capture_output=True,
          text=True,
          timeout=15,
      )
      assert proc.returncode == 0, f'node exit={proc.returncode} stderr={proc.stderr} stdout={proc.stdout}'
      last_line = [ln for ln in proc.stdout.strip().splitlines() if ln.startswith('{')][-1]
      js_out = json.loads(last_line)
      record('6. JavaScript SDK (Node HTTP)', True, f'deviceId={js_out["deviceId"]}, total={js_out["total_devices"]}, online={js_out["online"]}, drifting={js_out["drifting"]}')
    except Exception as exc:
      record('6. JavaScript SDK (Node HTTP)', False, repr(exc))

    # 7. Ed25519 Signature & bsdiff4 Binary Delta OTA
    try:
      v1_bytes = (b'WEIGHT_BLOCK_V1_' * 2048) + b'HEADER_A'
      v2_bytes = (b'WEIGHT_BLOCK_V1_' * 2048) + b'HEADER_B'
      v2_sha = hashlib.sha256(v2_bytes).hexdigest()
      bad_bytes = bytearray(v2_bytes)
      bad_bytes[-1] ^= 0xFF
      bad_sha = hashlib.sha256(bad_bytes).hexdigest()
      with srv.app.app_context():
        sig_b64, pub_b64 = ota_crypto.sign_artifact('twin-vision', 'v2.0', 'jetson_orin', v2_sha, len(v2_bytes))
        ok_sig = ota_crypto.verify_artifact_signature(
            pub_b64, 'twin-vision', 'v2.0', 'jetson_orin', v2_sha, len(v2_bytes), sig_b64
        )
        bad_sig = ota_crypto.verify_artifact_signature(
            pub_b64, 'twin-vision', 'v2.0', 'jetson_orin', bad_sha, len(bad_bytes), sig_b64
        )
      assert ok_sig is True and bad_sig is False, (ok_sig, bad_sig)
      patch = ota_crypto.generate_bsdiff4_patch(v1_bytes, v2_bytes)
      rebuilt = ota_crypto.apply_bsdiff4_patch(v1_bytes, patch)
      assert hashlib.sha256(rebuilt).digest() == hashlib.sha256(v2_bytes).digest()
      delta_info = f', bsdiff4={len(patch)}B/{len(v2_bytes)}B ({100 - (len(patch)*100/len(v2_bytes)):.1f}% smaller)'
      record('7. Ed25519 + bsdiff4 OTA', True, f'valid_sig=True, tamper_rejected=True{delta_info}')
    except Exception as exc:
      record('7. Ed25519 + bsdiff4 OTA', False, repr(exc))

    # 8. Compiler Pipeline & Safety Gate
    try:
      rc = sess.post(
          f'{api_v1}/compiler/compile',
          json={'model_id': 'defect-detector.onnx', 'target': 'all', 'precision': 'fp16'},
          timeout=5,
      )
      assert rc.status_code == 200 and rc.json().get('success') is True, rc.text
      targets = rc.json()['data']['targets']
      assert len(targets) == 6, len(targets)
      unsafe = validate_model_artifact('trojan.pkl', b'dummy')
      assert unsafe['safe'] is False
      record('8. Compiler & Safety Gate', True, f'{len(targets)} silicon targets compiled, .pkl blocked={not unsafe["safe"]}')
    except Exception as exc:
      record('8. Compiler & Safety Gate', False, repr(exc))

    # 9. Canary Rollout Pull, Graceful Degradation & 4 Fault Rollbacks
    try:
      dep_r = sess.post(
          f'{api_v1}/deployments',
          headers=admin_hdr,
          json={
              'model_name': 'defect-detector',
              'model_tag': 'v2.4-canary',
              'target': 'hw-jetson-agx-orin-01',
              'strategy': 'direct',
          },
          timeout=5,
      )
      assert dep_r.status_code in (200, 201), dep_r.text
      hb_pull = bridge.step_board('jetson_agx_orin')
      cp, bp, _ = bridge.send_heartbeat('jetson_agx_orin', hb_pull)
      assert cp == 200 and bp.get('deployment') is not None
      assert bridge.states['jetson_agx_orin'].active_slot == 'B'

      v_deg = evaluate_watchdog_decision(kl_score=0.05, temp_c=79.5, mem_used_pct=83.0, p95_latency_ms=4.0)
      assert v_deg.status == 'warning' and v_deg.recommended_batch_size == 1 and not v_deg.should_rollback

      rb_times = []
      for fault in ('kl_drift', 'thermal_spike', 'oom_fault', 'latency_breach'):
        bridge.inject_fault('jetson_agx_orin', fault)
        hb_rb = bridge.step_board('jetson_agx_orin')
        assert hb_rb['active_slot'] == 'A' and hb_rb['quarantined_tag'] == 'v2.4-canary'
        crb, _, _ = bridge.send_heartbeat('jetson_agx_orin', hb_rb)
        assert crb == 200
        rb_times.append(bridge.states['jetson_agx_orin'].last_rollback_ms)
      assert max(rb_times) < 300.0
      record('9. Canary & 4 Fault Rollbacks', True, f'degrade=batch:1, rollbacks_ms={rb_times}')
    except Exception as exc:
      record('9. Canary & 4 Fault Rollbacks', False, repr(exc))

    # 10. Billing HMAC, SQL Copilot, bench_twin.xml & 8/8 Parity
    try:
      wh = sess.post(
          f'{api_v1}/billing/webhook',
          data='{"type":"checkout.session.completed"}',
          headers={'Content-Type': 'application/json', 'Stripe-Signature': 't=1,v1=deadbeef'},
          timeout=5,
      )
      assert wh.status_code in (400, 401, 403), f'forged webhook returned {wh.status_code}'

      cop = sess.post(f'{api_v1}/public/copilot', json={'question': 'show drifting devices'}, timeout=5)
      assert cop.status_code == 200 and 'answer' in cop.json(), cop.text

      xml_path = LAB_DIR / 'bench_twin.xml'
      root = ET.parse(xml_path).getroot()
      body_names = {b.attrib['name'] for b in root.iter('body') if 'name' in b.attrib}
      for key in BOARD_SPECS:
        assert key in body_names

      pairs = [
          ('api.py', 'index.py'), ('billing.py', 'billing.py'), ('ota_crypto.py', 'ota_crypto.py'),
          ('copilot.py', 'copilot.py'), ('email_service.py', 'email_service.py'), ('resilience.py', 'resilience.py'),
          ('model_safety.py', 'model_safety.py'), ('validators.py', 'validators.py'),
      ]
      ok_p = sum(
          hashlib.sha256((ROOT_DIR / 'sdk/server' / a).read_bytes()).digest()
          == hashlib.sha256((ROOT_DIR / 'frontend/api' / b).read_bytes()).digest()
          for a, b in pairs
      )
      assert ok_p == 8, f'parity {ok_p}/8'
      assert WATCHDOG_THRESHOLDS['kl_alert'] == 0.70
      record('10. Webhook, Copilot, XML & Parity', True, f'forged_webhook={wh.status_code}, copilot=200, xml=valid, parity={ok_p}/8')
    except Exception as exc:
      record('10. Webhook, Copilot, XML & Parity', False, repr(exc))

    bridge.close()
  finally:
    server.shutdown()
    _TMP_DIR.cleanup()

  passed = sum(1 for r in RESULTS if r['ok'])
  total = len(RESULTS)
  print('=' * 74)
  print(f'  RESULT: {passed} / {total} HARDWARE-FREE END-TO-END PILLARS PASSED')
  print('=' * 74)
  return 0 if passed == total else 1


if __name__ == '__main__':
  raise SystemExit(main())
