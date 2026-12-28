"""Shared SI-calibrated silicon specs and edge-agent watchdog rules.

Pure Python (no MuJoCo DLL import) so both the MuJoCo Studio plugin
(`sim_plugin.py`) and the real control-plane bridge (`bench_twin_bridge.py`)
stay locked to the exact hardware profiles on https://mlopsde.me/benchmarks
and the production thresholds in `edge-agent/drift.go` and `edge-agent/cgroup.go`.
"""

from __future__ import annotations

import dataclasses

# Matches edge-agent/drift.go (DefaultDriftConfig) and edge-agent/cgroup.go (DefaultCgroupConfig).
WATCHDOG_THRESHOLDS = {
    'kl_warn': 0.40,
    'kl_alert': 0.70,
    'min_confidence': 0.45,
    'max_p95_latency_ms': 150.0,
    'max_consec_crash': 3,
    'mem_degrade_pct': 80.0,
    'mem_crit_pct': 90.0,
    'thermal_warn_c': 78.0,
    'thermal_crit_c': 85.0,
}

# Exact dimensions (m), masses (kg), power (W), and benchmarked latency/FPS from BenchmarksPage.jsx.
BOARD_SPECS = {
    'jetson_agx_orin': {
        'device_id': 'hw-jetson-agx-orin-01',
        'label': 'Jetson AGX Orin 64GB',
        'hw_class': 'jetson_orin',
        'arch': 'aarch64',
        'os': 'linux',
        'runtime': 'TensorRT 10.0 FP16',
        'dims': (0.110, 0.110, 0.07165),
        'pos': (-0.34, -0.23, 0.0),
        'mass': 0.78,
        'ram_total_mb': 65536,
        'base_ram_mb': 1850,
        'base_latency_ms': 2.8,
        'base_fps': 357.0,
        'power_w': 32.0,
        'thermal_r': 1.02,
        'thermal_tau_s': 6.0,
        'pcb_rgba': (0.10, 0.12, 0.14, 1.0),
        'sink_rgba': (0.18, 0.20, 0.24, 1.0),
    },
    'rpi5_hailo': {
        'device_id': 'hw-rpi5-hailo-ai-06',
        'label': 'Raspberry Pi 5 + Hailo-8',
        'hw_class': 'rpi5_hailo',
        'arch': 'arm64',
        'os': 'linux',
        'runtime': 'HailoRT HEF INT8',
        'dims': (0.085, 0.056, 0.022),
        'pos': (-0.10, -0.23, 0.0),
        'mass': 0.11,
        'ram_total_mb': 8192,
        'base_ram_mb': 320,
        'base_latency_ms': 6.1,
        'base_fps': 163.0,
        'power_w': 8.5,
        'thermal_r': 2.65,
        'thermal_tau_s': 4.5,
        'pcb_rgba': (0.09, 0.34, 0.22, 1.0),
        'sink_rgba': (0.62, 0.64, 0.68, 1.0),
    },
    'rock5b_rk3588': {
        'device_id': 'hw-rock5b-rk3588-08',
        'label': 'Radxa ROCK 5B (RK3588)',
        'hw_class': 'rk3588',
        'arch': 'aarch64',
        'os': 'linux',
        'runtime': 'RKNN-Toolkit2 INT8',
        'dims': (0.100, 0.072, 0.020),
        'pos': (0.14, -0.23, 0.0),
        'mass': 0.14,
        'ram_total_mb': 16384,
        'base_ram_mb': 410,
        'base_latency_ms': 8.2,
        'base_fps': 121.0,
        'power_w': 7.2,
        'thermal_r': 2.78,
        'thermal_tau_s': 4.8,
        'pcb_rgba': (0.11, 0.19, 0.35, 1.0),
        'sink_rgba': (0.28, 0.30, 0.34, 1.0),
    },
}


@dataclasses.dataclass(frozen=True)
class WatchdogVerdict:
  """Deterministic verdict matching edge-agent/drift.go Evaluate()."""

  status: str  # 'online' | 'warning' | 'drift'
  should_rollback: bool
  degrade_action: str  # 'none' | 'reduce_batch_size' | 'atomic_rollback'
  recommended_batch_size: int
  reason: str


def step_thermal_rc(
    cur_temp_c: float,
    ambient_temp_c: float,
    power_w: float,
    thermal_r: float,
    thermal_tau_s: float,
    load_frac: float,
    dt_s: float,
) -> float:
  """Advance a board's junction temperature with a first-order thermal RC step."""
  clamped_load = max(0.05, min(1.0, load_frac))
  steady_c = ambient_temp_c + power_w * thermal_r * (0.42 + 0.58 * clamped_load)
  alpha = max(0.0, min(1.0, dt_s / max(0.1, thermal_tau_s)))
  return cur_temp_c + (steady_c - cur_temp_c) * alpha


def evaluate_watchdog_decision(
    *,
    kl_score: float,
    temp_c: float,
    mem_used_pct: float,
    p95_latency_ms: float,
    avg_confidence: float = 0.94,
    crash_streak: int = 0,
) -> WatchdogVerdict:
  """Evaluate local health gates verbatim against edge-agent thresholds."""
  th = WATCHDOG_THRESHOLDS
  if crash_streak >= th['max_consec_crash']:
    return WatchdogVerdict(
        'drift', True, 'atomic_rollback', 1, f'runtime_crash_streak_{crash_streak}'
    )
  if temp_c >= th['thermal_crit_c']:
    return WatchdogVerdict(
        'drift', True, 'atomic_rollback', 1, f'thermal_critical_{temp_c:.1f}C'
    )
  if mem_used_pct >= th['mem_crit_pct']:
    return WatchdogVerdict(
        'drift', True, 'atomic_rollback', 1, f'oom_risk_{mem_used_pct:.1f}%'
    )
  if kl_score >= th['kl_alert']:
    return WatchdogVerdict(
        'drift',
        True,
        'atomic_rollback',
        1,
        f"kl_divergence_breach_{kl_score:.3f}>={th['kl_alert']:.2f}",
    )
  if avg_confidence < th['min_confidence']:
    return WatchdogVerdict(
        'drift',
        True,
        'atomic_rollback',
        1,
        f"confidence_drop_{avg_confidence:.3f}<{th['min_confidence']:.2f}",
    )
  if p95_latency_ms > th['max_p95_latency_ms']:
    return WatchdogVerdict(
        'drift',
        True,
        'atomic_rollback',
        1,
        f"p95_latency_breach_{p95_latency_ms:.1f}ms>{th['max_p95_latency_ms']:.1f}ms",
    )

  if temp_c >= th['thermal_warn_c']:
    return WatchdogVerdict(
        'warning', False, 'reduce_batch_size', 1, f'thermal_warning_{temp_c:.1f}C'
    )
  if mem_used_pct >= th['mem_degrade_pct']:
    return WatchdogVerdict(
        'warning', False, 'reduce_batch_size', 1, f'memory_pressure_{mem_used_pct:.1f}%'
    )
  if kl_score >= th['kl_warn']:
    return WatchdogVerdict(
        'warning', False, 'none', 4, f'kl_warning_{kl_score:.3f}'
    )
  return WatchdogVerdict('online', False, 'none', 4, '')
