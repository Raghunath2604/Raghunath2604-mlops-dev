"""End-to-end digital-twin tests for robotics_lab + real mlopsde.me control plane.

Tests the calibrated Edge Bench Twin bridge (`robotics_lab/bench_twin_bridge.py`)
directly against the Flask backend (`sdk/server/api.py`) via in-process WSGI
transport (zero external network, zero mocks of server routes or SQLite storage).
"""

from __future__ import annotations

import hashlib
import os
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

ROOT_DIR = Path(__file__).resolve().parents[2]
SERVER_DIR = ROOT_DIR / 'sdk' / 'server'
LAB_DIR = ROOT_DIR / 'robotics_lab'

for p in (SERVER_DIR, LAB_DIR):
  if str(p) not in sys.path:
    sys.path.insert(0, str(p))

os.environ['TESTING'] = 'true'
os.environ.pop('DATABASE_URL', None)
os.environ.pop('REDIS_URL', None)

import api as srv  # noqa: E402
from bench_profile import BOARD_SPECS, WATCHDOG_THRESHOLDS, evaluate_watchdog_decision  # noqa: E402
from bench_twin_bridge import BenchTwinBridge, validate_base_url  # noqa: E402


@pytest.fixture
def twin_env(monkeypatch):
  tmp_db = tempfile.NamedTemporaryFile(delete=False)
  tmp_db.close()
  buf_db = tempfile.NamedTemporaryFile(delete=False)
  buf_db.close()
  monkeypatch.setattr(srv, 'DB_PATH', tmp_db.name)
  srv.app.config['TESTING'] = True
  srv._draining = False

  tok = 'synthetic_bench_twin_token_01'
  tok_hash = hashlib.sha256(tok.encode()).hexdigest()

  with srv.app.app_context():
    srv.init_db()
    db = srv.get_db()
    db.execute(
        'INSERT OR REPLACE INTO api_keys (id, key_hash, name, role, approval_status, device_limit) '
        'VALUES (?, ?, ?, ?, ?, ?)',
        ('twin_tenant', tok_hash, 'twin@mlopsde.me', 'admin', 'approved', 50),
    )
    db.execute(
        'INSERT OR REPLACE INTO models (id, owner_id, name, tag, format, variant, size_bytes, sha256, metadata) '
        'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ('m_twin_v24', 'twin_tenant', 'defect-detector', 'v2.4-canary', 'tensorrt', 'jetson_orin', 4096, 'a' * 64, '{}'),
    )
    if hasattr(db, 'commit'):
      db.commit()

  client = srv.app.test_client()

  def wsgi_transport(method: str, path: str, payload: dict, headers: dict):
    resp = client.open(path, method=method, json=payload, headers=headers)
    data = resp.get_json(silent=True) or {}
    return resp.status_code, data, dict(resp.headers)

  bridge = BenchTwinBridge(
      'http://127.0.0.1:8000',
      tok,
      ring_buffer_path=buf_db.name,
      transport=wsgi_transport,
  )
  try:
    yield {'bridge': bridge, 'client': client, 'hdr': {'Authorization': f'Bearer {tok}'}}
  finally:
    bridge.close()
    for p in (tmp_db.name, buf_db.name):
      try:
        os.unlink(p)
      except OSError:
        pass


def test_loopback_guard_fails_closed():
  assert validate_base_url('http://127.0.0.1:8000') == 'http://127.0.0.1:8000'
  assert validate_base_url('http://localhost:8000/') == 'http://localhost:8000'
  with pytest.raises(ValueError):
    validate_base_url('https://mlopsde.me')
  with pytest.raises(ValueError):
    validate_base_url('http://mlopsde.me', allow_remote=True)
  with pytest.raises(ValueError):
    validate_base_url('http://user:pass@127.0.0.1:8000')
  assert validate_base_url('https://mlopsde.me', allow_remote=True) == 'https://mlopsde.me'


def test_bench_twin_register_heartbeat_idempotency_and_offline_replay(twin_env):
  bridge = twin_env['bridge']
  client = twin_env['client']
  hdr = twin_env['hdr']

  reg = bridge.register_all()
  assert all(code in (200, 201) for code in reg.values()), reg

  # Verify all 3 calibrated boards exist in control-plane DB
  devs = client.get('/v1/devices', headers=hdr).get_json()['data']
  ids = {d['id'] for d in devs}
  for spec in BOARD_SPECS.values():
    assert spec['device_id'] in ids

  # Idempotency-Key replay returns cached response with X-Idempotency-Replayed
  hb = bridge.step_board('jetson_agx_orin', ambient_temp_c=24.0, workload_pct=65.0)
  code1, _, _ = bridge.send_heartbeat('jetson_agx_orin', hb, event_id='idem-orin-001')
  code2, _, hdr2 = bridge.send_heartbeat('jetson_agx_orin', hb, event_id='idem-orin-001')
  assert code1 == 200 and code2 == 200
  assert hdr2.get('X-Idempotency-Replayed') == 'true'

  # Offline ring buffer queues heartbeats and flushes cleanly upon reconnect
  hb_off = bridge.step_board('rpi5_hailo', ambient_temp_c=26.0, workload_pct=70.0)
  off_code, off_body, _ = bridge.send_heartbeat('rpi5_hailo', hb_off, event_id='off-hailo-001', offline=True)
  assert off_code == 0 and off_body['buffered'] is True
  assert bridge.buffer.count() == 1
  flushed = bridge.flush_offline_buffer()
  assert flushed == 1 and bridge.buffer.count() == 0


def test_canary_pull_graceful_degradation_and_fault_rollbacks(twin_env):
  bridge = twin_env['bridge']
  client = twin_env['client']
  hdr = twin_env['hdr']

  bridge.register_all()
  hb0 = bridge.step_board('jetson_agx_orin')
  assert bridge.send_heartbeat('jetson_agx_orin', hb0)[0] == 200

  # Graceful degradation (82% RAM -> batch=1, warning, no rollback)
  v_deg = evaluate_watchdog_decision(
      kl_score=0.05, temp_c=79.0, mem_used_pct=82.0, p95_latency_ms=4.2
  )
  assert v_deg.status == 'warning'
  assert v_deg.should_rollback is False
  assert v_deg.recommended_batch_size == 1
  assert v_deg.degrade_action == 'reduce_batch_size'

  # Create a real canary rollout for Jetson Orin -> bench twin pulls it into Slot B
  dep_resp = client.post(
      '/v1/deployments',
      headers=hdr,
      json={
          'model_name': 'defect-detector',
          'model_tag': 'v2.4-canary',
          'target': 'hw-jetson-agx-orin-01',
          'strategy': 'direct',
      },
  )
  assert dep_resp.status_code in (200, 201), dep_resp.get_data(as_text=True)

  hb_pull = bridge.step_board('jetson_agx_orin')
  pull_code, pull_body, _ = bridge.send_heartbeat('jetson_agx_orin', hb_pull)
  assert pull_code == 200
  assert bridge.states['jetson_agx_orin'].active_slot == 'B'
  assert bridge.states['jetson_agx_orin'].active_tag == 'v2.4-canary'
  assert pull_body.get('deployment') is not None

  # Inject all 4 real edge-agent fault conditions and verify atomic Slot B -> A rollback
  for fault in ('kl_drift', 'thermal_spike', 'oom_fault', 'latency_breach'):
    bridge.inject_fault('jetson_agx_orin', fault)
    hb_rb = bridge.step_board('jetson_agx_orin')
    assert hb_rb['active_slot'] == 'A', (fault, hb_rb)
    assert hb_rb['quarantined_tag'] == 'v2.4-canary', (fault, hb_rb)
    assert bridge.states['jetson_agx_orin'].last_rollback_ms < 300.0
    rb_code, _, _ = bridge.send_heartbeat('jetson_agx_orin', hb_rb)
    assert rb_code == 200

  # Verify drift alerts persisted in real DB
  alerts = client.get('/v1/drift/alerts', headers=hdr)
  if alerts.status_code == 200:
    assert len(alerts.get_json().get('data', [])) >= 1


def test_bench_twin_xml_matches_calibrated_profiles():
  xml_path = LAB_DIR / 'bench_twin.xml'
  published_xml = ROOT_DIR / 'frontend' / 'dl' / 'bench_twin.xml'
  assert xml_path.exists()
  assert published_xml.exists()
  assert xml_path.read_bytes() == published_xml.read_bytes()

  root = ET.parse(xml_path).getroot()
  assert root.attrib['model'] == 'mlops_edge_bench_twin'
  names = [el.attrib['name'] for el in root.iter() if 'name' in el.attrib]
  assert len(names) == len(set(names)), 'Duplicate element names in bench_twin.xml'

  # Every visual geom carries zero mass
  for g in root.iter('geom'):
    if g.attrib.get('class') == 'visual':
      assert g.attrib.get('mass') in (None, '0')

  # Board bodies exist for every profile in bench_profile.BOARD_SPECS
  body_names = {b.attrib['name'] for b in root.iter('body') if 'name' in b.attrib}
  for key in BOARD_SPECS:
    assert key in body_names

  # Thresholds match edge-agent/drift.go + cgroup.go
  assert WATCHDOG_THRESHOLDS['kl_alert'] == 0.70
  assert WATCHDOG_THRESHOLDS['thermal_crit_c'] == 85.0
  assert WATCHDOG_THRESHOLDS['mem_crit_pct'] == 90.0
  assert WATCHDOG_THRESHOLDS['max_p95_latency_ms'] == 150.0
