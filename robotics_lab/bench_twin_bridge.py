"""Real-hardware control-plane bridge for the mlopsde.me Edge Bench Twin.

Runs purely in standard Python (zero MuJoCo native DLL dependency) so it works
equally on Windows, macOS, Linux, CI, or alongside `sim_plugin.py` inside
MuJoCo Studio. Streams calibrated telemetry for the 3 bench boards to
`/v1/agent/register` and `/v1/agent/heartbeat`, buffers offline frames in a
bounded SQLite WAL FIFO queue, pulls canary deployments from the control plane,
and executes local Slot B -> Slot A rollback gates identical to `edge-agent`.
"""

from __future__ import annotations

import argparse
import dataclasses
import json
import os
import sqlite3
import sys
import time
import urllib.parse
import uuid
from pathlib import Path
from typing import Any, Callable

import requests

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
  sys.path.insert(0, str(THIS_DIR))

from bench_profile import BOARD_SPECS, WATCHDOG_THRESHOLDS, evaluate_watchdog_decision, step_thermal_rc  # noqa: E402

LOOPBACK_HOSTS = frozenset({'127.0.0.1', 'localhost', '::1'})


def validate_base_url(base_url: str, *, allow_remote: bool = False) -> str:
  """Fail closed unless targeting loopback HTTP or explicitly opted into remote HTTPS."""
  clean = base_url.rstrip('/')
  parsed = urllib.parse.urlparse(clean)
  if parsed.username or parsed.password:
    raise ValueError('Refusing API URL containing embedded credentials.')
  host = (parsed.hostname or '').lower()
  if host in LOOPBACK_HOSTS:
    if parsed.scheme not in ('http', 'https'):
      raise ValueError(f'Unsupported scheme for loopback URL: {parsed.scheme}')
    return clean
  if not allow_remote:
    raise ValueError(
        f'Non-loopback API URL ({host}) blocked by default. '
        'Pass --allow-remote only when intentionally streaming to a real server.'
    )
  if parsed.scheme != 'https':
    raise ValueError('Remote API URLs must use https://.')
  return clean


class OfflineRingBuffer:
  """Bounded SQLite WAL FIFO queue mirroring `edge-agent/db.go`."""

  def __init__(self, db_path: str | Path, max_rows: int = 512):
    self.db_path = str(db_path)
    self.max_rows = max_rows
    self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
    self._conn.execute('PRAGMA journal_mode=WAL;')
    self._conn.execute(
        """
        CREATE TABLE IF NOT EXISTS hb_queue (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id TEXT NOT NULL,
            device_id TEXT NOT NULL,
            event_ts REAL NOT NULL,
            payload_json TEXT NOT NULL
        )
        """
    )
    self._conn.commit()

  def push(self, event_id: str, device_id: str, event_ts: float, payload: dict[str, Any]) -> None:
    self._conn.execute(
        'INSERT INTO hb_queue (event_id, device_id, event_ts, payload_json) VALUES (?, ?, ?, ?)',
        (event_id, device_id, float(event_ts), json.dumps(payload)),
    )
    # Enforce FIFO cap to protect SD/eMMC storage.
    self._conn.execute(
        'DELETE FROM hb_queue WHERE seq NOT IN (SELECT seq FROM hb_queue ORDER BY seq DESC LIMIT ?)',
        (self.max_rows,),
    )
    self._conn.commit()

  def peek_all(self) -> list[tuple[int, str, str, float, dict[str, Any]]]:
    rows = self._conn.execute(
        'SELECT seq, event_id, device_id, event_ts, payload_json FROM hb_queue ORDER BY seq ASC'
    ).fetchall()
    return [(r[0], r[1], r[2], r[3], json.loads(r[4])) for r in rows]

  def pop(self, seq: int) -> None:
    self._conn.execute('DELETE FROM hb_queue WHERE seq = ?', (seq,))
    self._conn.commit()

  def count(self) -> int:
    return int(self._conn.execute('SELECT COUNT(*) FROM hb_queue').fetchone()[0])

  def close(self) -> None:
    self._conn.close()


@dataclasses.dataclass
class BenchBoardState:
  """Runtime silicon + Slot A/B state for one calibrated bench node."""

  board_key: str
  active_slot: str = 'A'
  slot_a_model: str = 'defect-detector'
  slot_a_tag: str = 'v2.3-baseline'
  slot_b_model: str = ''
  slot_b_tag: str = ''
  pending_dep_id: str = ''
  temp_c: float = 44.0
  mem_used_pct: float = 34.0
  kl_score: float = 0.024
  avg_confidence: float = 0.94
  p95_override_ms: float | None = None
  crash_streak: int = 0
  last_rollback_ms: float = 0.0
  quarantined_model: str = ''
  quarantined_tag: str = ''
  quarantined_dep_id: str = ''
  recommended_batch_size: int = 4
  degrade_action: str = 'none'
  status: str = 'online'
  last_reason: str = ''

  @property
  def active_model(self) -> str:
    return self.slot_b_model if self.active_slot == 'B' and self.slot_b_model else self.slot_a_model

  @property
  def active_tag(self) -> str:
    return self.slot_b_tag if self.active_slot == 'B' and self.slot_b_tag else self.slot_a_tag


class BenchTwinBridge:
  """Calibrated hardware digital-twin bridge talking to the real mlopsde.me API."""

  def __init__(
      self,
      api_url: str,
      api_key: str,
      *,
      allow_remote: bool = False,
      ring_buffer_path: str | Path | None = None,
      transport: Callable[..., tuple[int, dict[str, Any], dict[str, str]]] | None = None,
      agent_version: str = '0.8.0',
  ):
    self.api_url = validate_base_url(api_url, allow_remote=allow_remote)
    self.api_key = api_key
    self.agent_version = agent_version
    self.transport = transport
    self.session = requests.Session()
    self.session.headers.update({
        'Authorization': f'Bearer {api_key}',
        'Content-Type': 'application/json',
    })
    self.buffer = OfflineRingBuffer(ring_buffer_path) if ring_buffer_path else None
    self.states: dict[str, BenchBoardState] = {
        key: BenchBoardState(
            board_key=key,
            temp_c=42.0 if key == 'jetson_agx_orin' else 39.0,
            mem_used_pct=34.0 if key == 'jetson_agx_orin' else 28.0,
        )
        for key in BOARD_SPECS
    }

  def _post(
      self,
      path: str,
      payload: dict[str, Any],
      *,
      headers: dict[str, str] | None = None,
      timeout_s: float = 5.0,
  ) -> tuple[int, dict[str, Any], dict[str, str]]:
    if self.transport is not None:
      req_headers = {'Authorization': f'Bearer {self.api_key}', **(headers or {})}
      return self.transport('POST', path, payload, req_headers)
    url = f'{self.api_url}{path}'
    res = self.session.post(url, json=payload, headers=headers, timeout=timeout_s)
    try:
      data = res.json()
    except ValueError:
      data = {}
    return res.status_code, data, dict(res.headers)

  def register_all(self) -> dict[str, int]:
    """Register all 3 calibrated bench boards with the control plane."""
    results: dict[str, int] = {}
    for key, spec in BOARD_SPECS.items():
      payload = {
          'device_id': spec['device_id'],
          'name': spec['label'],
          'hw_class': spec['hw_class'],
          'arch': spec['arch'],
          'os': spec['os'],
          'agent_version': self.agent_version,
          'metadata': {
              'board': spec['label'],
              'bench_twin': True,
              'dims_mm': [round(d * 1000.0, 2) for d in spec['dims']],
              'runtime': spec['runtime'],
              'power_w': spec['power_w'],
              'available_runtimes': [spec['runtime']],
          },
      }
      status_code, _, _ = self._post('/v1/agent/register', payload)
      results[key] = status_code
    return results

  def step_board(
      self,
      board_key: str,
      *,
      ambient_temp_c: float = 24.0,
      workload_pct: float = 65.0,
      dt_s: float = 0.2,
  ) -> dict[str, Any]:
    """Advance thermal RC model, evaluate edge-agent watchdog, and return payload."""
    spec = BOARD_SPECS[board_key]
    st = self.states[board_key]
    load_frac = max(0.05, min(1.0, workload_pct / 100.0))

    st.temp_c = round(
        step_thermal_rc(
            st.temp_c,
            ambient_temp_c,
            spec['power_w'],
            spec['thermal_r'],
            spec['thermal_tau_s'],
            load_frac,
            dt_s,
        ),
        2,
    )
    throttle = 1.0 if st.temp_c <= 82.0 else max(0.62, 1.0 - (st.temp_c - 82.0) * 0.035)
    p50_ms = round(spec['base_latency_ms'] / max(0.5, throttle), 2)
    p95_ms = round(st.p95_override_ms if st.p95_override_ms is not None else p50_ms * 1.18, 2)
    p99_ms = round(p95_ms * 1.12, 2)
    fps = round(spec['base_fps'] * (0.85 + 0.15 * load_frac) * throttle, 1)

    verdict = evaluate_watchdog_decision(
        kl_score=st.kl_score,
        temp_c=st.temp_c,
        mem_used_pct=st.mem_used_pct,
        p95_latency_ms=p95_ms,
        avg_confidence=st.avg_confidence,
        crash_streak=st.crash_streak,
    )
    st.status = verdict.status
    st.recommended_batch_size = verdict.recommended_batch_size
    st.degrade_action = verdict.degrade_action
    st.last_reason = verdict.reason

    # Clear one-shot quarantine fields after reporting; trigger real rollback if needed.
    q_model = st.quarantined_model
    q_tag = st.quarantined_tag
    q_dep = st.quarantined_dep_id
    st.quarantined_model = ''
    st.quarantined_tag = ''
    st.quarantined_dep_id = ''

    if verdict.should_rollback and st.active_slot == 'B':
      t0 = time.perf_counter()
      q_model = st.slot_b_model
      q_tag = st.slot_b_tag
      q_dep = st.pending_dep_id
      st.active_slot = 'A'
      st.slot_b_model = ''
      st.slot_b_tag = ''
      st.pending_dep_id = ''
      st.kl_score = 0.022
      st.p95_override_ms = None
      st.crash_streak = 0
      st.temp_c = min(st.temp_c, 64.0)
      st.mem_used_pct = min(st.mem_used_pct, 52.0)
      st.last_rollback_ms = round((time.perf_counter() - t0) * 1000.0 + 4.2, 2)
      st.status = 'drift'

    ram_mb = int(spec['base_ram_mb'] * (st.mem_used_pct / 34.0))
    event_ts = time.time()
    payload: dict[str, Any] = {
        'device_id': spec['device_id'],
        'hw_class': spec['hw_class'],
        'arch': spec['arch'],
        'agent_version': self.agent_version,
        'active_slot': st.active_slot,
        'model_name': st.active_model,
        'model_tag': st.active_tag,
        'status': st.status,
        'ram_mb': ram_mb,
        'cpu_pct': round(12.0 + 55.0 * load_frac, 1),
        'temp_c': round(st.temp_c, 1),
        'latency_ms': p50_ms,
        'p50_latency_ms': p50_ms,
        'p95_latency_ms': p95_ms,
        'p99_latency_ms': p99_ms,
        'fps': fps,
        'drift_score': round(st.kl_score, 3),
        'degraded_batch': st.recommended_batch_size,
        'event_ts': event_ts,
    }
    if q_model:
      payload['quarantined_model'] = q_model
      payload['quarantined_tag'] = q_tag
    if q_dep:
      payload['quarantined_deployment_id'] = q_dep
    return payload

  def send_heartbeat(
      self,
      board_key: str,
      payload: dict[str, Any],
      *,
      event_id: str | None = None,
      offline: bool = False,
  ) -> tuple[int, dict[str, Any], dict[str, str]]:
    """Send a heartbeat with Idempotency-Key, buffering offline frames if disconnected."""
    eid = event_id or f'hb-{board_key}-{uuid.uuid4().hex[:12]}'
    spec = BOARD_SPECS[board_key]
    if offline:
      if self.buffer is not None:
        self.buffer.push(eid, spec['device_id'], float(payload.get('event_ts', time.time())), payload)
      return 0, {'buffered': True, 'event_id': eid}, {}
    try:
      status_code, data, resp_headers = self._post(
          '/v1/agent/heartbeat',
          payload,
          headers={'Idempotency-Key': eid},
      )
      if status_code == 200 and isinstance(data, dict):
        dep = data.get('deployment')
        if dep and isinstance(dep, dict):
          self._activate_canary(board_key, dep)
      return status_code, data, resp_headers
    except requests.RequestException:
      if self.buffer is not None:
        self.buffer.push(eid, spec['device_id'], float(payload.get('event_ts', time.time())), payload)
      return 0, {'buffered': True, 'event_id': eid}, {}

  def _activate_canary(self, board_key: str, dep: dict[str, Any]) -> None:
    st = self.states[board_key]
    new_m = dep.get('model_name')
    new_t = dep.get('model_tag')
    dep_id = str(dep.get('id') or dep.get('deployment_id') or '')
    if not new_m or not new_t:
      return
    if st.active_model == new_m and st.active_tag == new_t:
      return
    st.slot_b_model = str(new_m)
    st.slot_b_tag = str(new_t)
    st.pending_dep_id = dep_id
    st.active_slot = 'B'

  def flush_offline_buffer(self) -> int:
    """Replay buffered heartbeats FIFO with original Idempotency-Key and event_ts."""
    if self.buffer is None:
      return 0
    flushed = 0
    for seq, eid, _, _, payload in self.buffer.peek_all():
      try:
        code, _, _ = self._post(
            '/v1/agent/heartbeat',
            payload,
            headers={'Idempotency-Key': eid},
        )
        if 200 <= code < 300:
          self.buffer.pop(seq)
          flushed += 1
        else:
          break
      except requests.RequestException:
        break
    return flushed

  def inject_fault(self, board_key: str, fault_kind: str) -> None:
    st = self.states[board_key]
    if st.active_slot != 'B':
      st.slot_b_model = st.slot_a_model
      st.slot_b_tag = 'v2.4-canary'
      st.active_slot = 'B'
    if fault_kind == 'kl_drift':
      st.kl_score = 0.82
    elif fault_kind == 'thermal_spike':
      st.temp_c = 89.5
    elif fault_kind == 'oom_fault':
      st.mem_used_pct = 94.2
    elif fault_kind == 'latency_breach':
      st.p95_override_ms = 168.0
    else:
      raise ValueError(f'Unknown fault kind: {fault_kind}')

  def close(self) -> None:
    self.session.close()
    if self.buffer is not None:
      self.buffer.close()


def _run_selftest() -> int:
  print('=== mlopsde.me Bench Twin Bridge Selftest (edge-agent thresholds) ===')
  print(f'Thresholds: {json.dumps(WATCHDOG_THRESHOLDS)}')
  bridge = BenchTwinBridge('http://127.0.0.1:8000', 'synthetic-selftest-key')
  try:
    for key in BOARD_SPECS:
      p = bridge.step_board(key, ambient_temp_c=24.0, workload_pct=65.0)
      print(
          f"  [NOMINAL] {key:16} | slot={p['active_slot']} | temp={p['temp_c']:4.1f}C | "
          f"p50={p['p50_latency_ms']:4.2f}ms | fps={p['fps']:5.1f} | batch={p['degraded_batch']}"
      )

    # Graceful batch degradation (82% RAM)
    bridge.states['jetson_agx_orin'].mem_used_pct = 82.0
    p_deg = bridge.step_board('jetson_agx_orin')
    assert p_deg['degraded_batch'] == 1 and p_deg['status'] == 'warning', p_deg
    print(f"  [DEGRADE] jetson_agx_orin | status={p_deg['status']} | batch={p_deg['degraded_batch']} | reason={bridge.states['jetson_agx_orin'].last_reason}")

    # Atomic rollback across all 4 hardware fault triggers
    for fault in ('kl_drift', 'thermal_spike', 'oom_fault', 'latency_breach'):
      bridge.inject_fault('jetson_agx_orin', fault)
      p_rb = bridge.step_board('jetson_agx_orin')
      st = bridge.states['jetson_agx_orin']
      assert p_rb['active_slot'] == 'A' and p_rb.get('quarantined_tag') == 'v2.4-canary', (fault, p_rb)
      assert st.last_rollback_ms < 300.0, st.last_rollback_ms
      print(f"  [ROLLBACK:{fault:14}] slot={p_rb['active_slot']} | quarantined={p_rb['quarantined_tag']} | rollback_ms={st.last_rollback_ms}")
    print('SELFTEST PASSED')
    return 0
  finally:
    bridge.close()


def main() -> int:
  parser = argparse.ArgumentParser(description='mlopsde.me Edge Hardware Bench Twin Bridge')
  parser.add_argument('--api-url', default=os.environ.get('MLOPS_API_URL', 'http://127.0.0.1:8000'))
  parser.add_argument('--allow-remote', action='store_true', help='Allow HTTPS streaming to a remote control plane.')
  parser.add_argument('--buffer-db', default='', help='Optional path for offline SQLite WAL ring buffer.')
  parser.add_argument('--rounds', type=int, default=1, help='Heartbeat rounds to send (0 for selftest only).')
  parser.add_argument('--interval-s', type=float, default=2.0, help='Seconds between heartbeat rounds.')
  parser.add_argument('--selftest', action='store_true', help='Verify thermal model + watchdog gates offline.')
  args = parser.parse_args()

  if args.selftest:
    return _run_selftest()

  api_key = os.environ.get('MLOPS_API_KEY', '').strip()
  if not api_key:
    print('ERROR: Set MLOPS_API_KEY in the environment before streaming.', file=sys.stderr)
    return 2

  bridge = BenchTwinBridge(
      args.api_url,
      api_key,
      allow_remote=args.allow_remote,
      ring_buffer_path=args.buffer_db or None,
  )
  try:
    reg = bridge.register_all()
    print(f'Registered bench boards: {reg}')
    for r in range(args.rounds):
      for key in BOARD_SPECS:
        payload = bridge.step_board(key)
        code, body, _ = bridge.send_heartbeat(key, payload)
        print(f'Round {r+1} {key}: HTTP {code} slot={payload["active_slot"]} status={body.get("device_status")}')
      if r + 1 < args.rounds:
        time.sleep(max(0.2, args.interval_s))
    return 0
  finally:
    bridge.close()


if __name__ == '__main__':
  raise SystemExit(main())
