"""Shared message contracts between sim_plugin.py and viewer_plugin.py."""

import dataclasses
from mujoco.studio import messages


@dataclasses.dataclass(frozen=True)
class BenchConfig(messages.Snapshot):
  """UI -> sim: live edge bench twin parameters."""

  conveyor_speed: float = 0.35
  ambient_temp_c: float = 24.0
  workload_pct: float = 65.0
  lid_target_rad: float = 0.55
  auto_scan: bool = True
  selected_board: str = 'jetson_agx_orin'


@dataclasses.dataclass(frozen=True)
class FaultInjectEvent(messages.Event):
  """UI -> sim: inject a real-world hardware fault on the canary slot."""

  fault_kind: str = 'kl_drift'  # 'kl_drift' | 'thermal_spike' | 'oom_fault' | 'latency_breach'


@dataclasses.dataclass(frozen=True)
class DeployCanaryEvent(messages.Event):
  """UI -> sim: promote a candidate model onto Slot B for canary soak."""

  model_tag: str = 'defect-detector:v2.4-int8'


@dataclasses.dataclass(frozen=True)
class ManualRollbackEvent(messages.Event):
  """UI -> sim: force an immediate Slot B -> Slot A watchdog rollback."""


@dataclasses.dataclass(frozen=True)
class BakeEvent(messages.Event):
  """UI -> sim: write the procedural MjSpec scene to scene.xml."""


@dataclasses.dataclass(frozen=True)
class BoardTelemetry(messages.Snapshot):
  """Latest physical + silicon metrics for one calibrated edge board."""

  board_key: str = ''
  label: str = ''
  runtime: str = ''
  temp_c: float = 0.0
  ram_pct: float = 0.0
  fps: float = 0.0
  latency_ms: float = 0.0
  power_w: float = 0.0
  batch_size: int = 4
  degrade_action: str = 'none'


@dataclasses.dataclass(frozen=True)
class BenchTelemetry(messages.Snapshot):
  """sim -> UI: latest-wins telemetry frame from the bench twin."""

  sim_time: float = 0.0
  active_slot: str = 'A'
  slot_a_tag: str = 'defect-detector:v2.3-trt'
  slot_b_tag: str = 'idle'
  watchdog_state: str = 'HEALTHY'  # HEALTHY | CANARY | DEGRADED | ROLLING_BACK | ROLLED_BACK
  batch_size: int = 4
  degrade_action: str = 'none'
  trigger_reason: str = ''
  kl_divergence: float = 0.018
  last_rollback_ms: float = 294.0
  fault_active: str = 'none'
  conveyor_x: float = 0.0
  lid_angle_rad: float = 0.0
  boards: tuple[BoardTelemetry, ...] = ()
