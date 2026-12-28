"""Viewer-side Dear ImGui Studio plugin for the mlopsde.me Edge Bench Twin."""

from __future__ import annotations

import messages as user_messages
from mujoco.studio import messages
from mujoco.studio import plugin
from mujoco.studio.app import plugins as app_plugins

imgui = app_plugins.imgui

BOARD_KEYS = ('jetson_agx_orin', 'rpi5_hailo', 'rock5b_rk3588')


class ViewerPlugin(plugin.ViewerPlugin):
  """Control panel for bench mechanics, silicon thermals, and Slot A/B faults."""

  conveyor_speed: float = 0.35
  ambient_temp_c: float = 24.0
  workload_pct: float = 65.0
  lid_target_rad: float = 0.55
  auto_scan: bool = True
  selected_board_idx: int = 0
  window_open: bool = True
  telemetry: user_messages.BenchTelemetry = user_messages.BenchTelemetry()

  @messages.handler
  def on_telemetry(self, snapshot: user_messages.BenchTelemetry) -> None:
    self.telemetry = snapshot

  def _push_config(self) -> None:
    self.viewer.send_to_sim(
        user_messages.BenchConfig(
            conveyor_speed=self.conveyor_speed,
            ambient_temp_c=self.ambient_temp_c,
            workload_pct=self.workload_pct,
            lid_target_rad=self.lid_target_rad,
            auto_scan=self.auto_scan,
            selected_board=BOARD_KEYS[self.selected_board_idx],
        )
    )

  def _build_mechanics_gui(self) -> None:
    imgui.SeparatorText('Bench & Gantry')
    changed = False
    c_auto, self.auto_scan = imgui.Checkbox('Auto-scan SMT gantry', self.auto_scan)
    changed |= c_auto
    c_spd, self.conveyor_speed = imgui.SliderFloat(
        'Conveyor speed', self.conveyor_speed, 0.05, 1.0, '%.2f m/s'
    )
    changed |= c_spd
    c_lid, self.lid_target_rad = imgui.SliderFloat(
        'Enclosure lid angle', self.lid_target_rad, 0.0, 1.75, '%.2f rad'
    )
    changed |= c_lid
    if changed:
      self._push_config()

  def _build_silicon_gui(self) -> None:
    imgui.SeparatorText('Silicon Thermal Load')
    changed = False
    c_amb, self.ambient_temp_c = imgui.SliderFloat(
        'Ambient temp', self.ambient_temp_c, 15.0, 48.0, '%.1f C'
    )
    changed |= c_amb
    c_load, self.workload_pct = imgui.SliderFloat(
        'Inference load', self.workload_pct, 10.0, 100.0, '%.0f%%'
    )
    changed |= c_load
    c_sel, self.selected_board_idx = imgui.Combo(
        'Fault target board', self.selected_board_idx, list(BOARD_KEYS)
    )
    changed |= c_sel
    if changed:
      self._push_config()

    if self.telemetry.boards and imgui.BeginTable(
        'BoardTelemetryTable###BoardTelemetryTable', 6
    ):
      imgui.TableSetupColumn('Board')
      imgui.TableSetupColumn('Temp')
      imgui.TableSetupColumn('RAM')
      imgui.TableSetupColumn('Batch')
      imgui.TableSetupColumn('FPS')
      imgui.TableSetupColumn('Latency')
      imgui.TableHeadersRow()
      for b in self.telemetry.boards:
        imgui.TableNextRow()
        imgui.TableNextColumn()
        imgui.TextUnformatted(b.label)
        imgui.TableNextColumn()
        imgui.TextUnformatted(f'{b.temp_c:.1f} C')
        imgui.TableNextColumn()
        imgui.TextUnformatted(f'{b.ram_pct:.0f}%')
        imgui.TableNextColumn()
        imgui.TextUnformatted(str(b.batch_size))
        imgui.TableNextColumn()
        imgui.TextUnformatted(f'{b.fps:.0f}')
        imgui.TableNextColumn()
        imgui.TextUnformatted(f'{b.latency_ms:.2f} ms')
      imgui.EndTable()

  def _build_watchdog_gui(self) -> None:
    t = self.telemetry
    imgui.SeparatorText('Slot A/B Watchdog (edge-agent parity)')
    imgui.TextUnformatted(
        f'State: {t.watchdog_state}  |  Slot: {t.active_slot}  |  Batch: {t.batch_size}'
    )
    imgui.TextUnformatted('Gates: KL>=0.70 | Temp>=85C | RAM>=90% | P95>150ms')
    imgui.TextUnformatted(f'Slot A: {t.slot_a_tag}')
    imgui.TextUnformatted(f'Slot B: {t.slot_b_tag}')
    imgui.TextUnformatted(
        f'KL Drift: {t.kl_divergence:.3f}  |  Last Rollback: {t.last_rollback_ms:.1f} ms'
    )
    if t.trigger_reason:
      imgui.TextUnformatted(f'Trigger: {t.trigger_reason}')

    if imgui.Button('Deploy Canary (Slot B)###DeployCanaryBtn'):
      self.viewer.send_to_sim(user_messages.DeployCanaryEvent())
    imgui.SameLine()
    if imgui.Button('Force Rollback###ForceRollbackBtn'):
      self.viewer.send_to_sim(user_messages.ManualRollbackEvent())

    if imgui.Button('Inject KL Drift (0.82)###FaultKLBtn'):
      self.viewer.send_to_sim(user_messages.FaultInjectEvent(fault_kind='kl_drift'))
    imgui.SameLine()
    if imgui.Button('Thermal Spike (89.5C)###FaultThermalBtn'):
      self.viewer.send_to_sim(user_messages.FaultInjectEvent(fault_kind='thermal_spike'))
    if imgui.Button('OOM Fault (94.2%)###FaultOOMBtn'):
      self.viewer.send_to_sim(user_messages.FaultInjectEvent(fault_kind='oom_fault'))
    imgui.SameLine()
    if imgui.Button('P95 Spike (168ms)###FaultLatencyBtn'):
      self.viewer.send_to_sim(user_messages.FaultInjectEvent(fault_kind='latency_breach'))

    imgui.Separator()
    if imgui.Button('Reset Bench###ResetBenchBtn'):
      self.viewer.send_to_sim(messages.ResetEvent())
    imgui.SameLine()
    if imgui.Button('Bake scene.xml###BakeSceneBtn'):
      self.viewer.send_to_sim(user_messages.BakeEvent())
    imgui.SetItemTooltip(
        'Write the current procedural MjSpec to robotics_lab/scene.xml.'
    )

  def build_gui(self) -> None:
    if not self.window_open:
      return
    expanded, self.window_open = imgui.Begin(
        'mlopsde.me Edge Hardware Bench Twin###EdgeBenchTwinWindow',
        self.window_open,
    )
    try:
      if not expanded:
        return
      self._build_mechanics_gui()
      self._build_silicon_gui()
      self._build_watchdog_gui()
    finally:
      imgui.End()

  @messages.handler
  def on_build_gui(self, event: messages.BuildGuiEvent) -> None:
    del event
    self.build_gui()
