"""Simulation-side MuJoCo Studio plugin for the mlopsde.me Edge Hardware Bench Twin.

Builds an SI-calibrated optical granite bench with:
  - Extruded aluminum SMT optical inspection gantry (Y-carriage + Z camera head)
  - Twin conveyor guide rails with a motorized PCB inspection sled
  - Three calibrated edge boards matching mlopsde.me/benchmarks:
      * NVIDIA Jetson AGX Orin 64GB (110 x 110 x 71.65 mm, 2.8 ms / 357 FPS)
      * Raspberry Pi 5 + Hailo-8   (85 x 56 x 22 mm,    6.1 ms / 163 FPS)
      * Radxa ROCK 5B (RK3588)     (100 x 72 x 20 mm,   8.2 ms / 121 FPS)
  - Hinged dual-blade Slot A / Slot B field enclosure with live thermal RC,
    RAM pressure, KL-divergence watchdog, and 294 ms automatic rollback.
"""

from __future__ import annotations

import math
import os
from bench_profile import BOARD_SPECS, WATCHDOG_THRESHOLDS, evaluate_watchdog_decision, step_thermal_rc
import messages as user_messages
import mujoco
from mujoco.studio import messages
from mujoco.studio import plugin

SCENE_XML = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), 'scene.xml'
)


def _add_box_pair(
    body: mujoco.MjsBody,
    name: str,
    size: tuple[float, float, float],
    pos: tuple[float, float, float],
    visual_rgba: tuple[float, float, float, float],
    d_vis: mujoco.MjsDefault,
    d_col: mujoco.MjsDefault,
    *,
    mass: float | None = None,
    density: float | None = None,
    collide: bool = True,
    material: str = '',
) -> None:
  """Attach a group-2 visual geom (zero mass) and optional group-3 collider."""
  vg = body.add_geom(
      d_vis,
      name=f'{name}_visual',
      type=mujoco.mjtGeom.mjGEOM_BOX,
      size=list(size),
      pos=list(pos),
      rgba=list(visual_rgba),
  )
  if material:
    vg.material = material
  if collide:
    kwargs = {}
    if mass is not None:
      kwargs['mass'] = mass
    elif density is not None:
      kwargs['density'] = density
    body.add_geom(
        d_col,
        name=f'{name}_collision',
        type=mujoco.mjtGeom.mjGEOM_BOX,
        size=list(size),
        pos=list(pos),
        rgba=[0.18, 0.62, 0.85, 0.42],
        **kwargs,
    )


def build_bench_spec() -> mujoco.MjSpec:
  """Construct the full SI-calibrated Edge Hardware Bench Twin MjSpec."""
  spec = mujoco.MjSpec()
  spec.modelname = 'mlops_edge_bench_twin'
  spec.compiler.angle = mujoco.mjtAngle.mjANGLE_RADIAN
  spec.compiler.autolimits = True

  spec.option.timestep = 0.002
  spec.option.integrator = mujoco.mjtIntegrator.mjINT_IMPLICITFAST
  spec.option.gravity = [0.0, 0.0, -9.81]

  spec.visual.headlight.diffuse = [0.55, 0.56, 0.60]
  spec.visual.headlight.ambient = [0.22, 0.23, 0.26]
  spec.visual.headlight.specular = [0.25, 0.25, 0.28]
  spec.visual.rgba.haze = [0.04, 0.05, 0.06, 1.0]
  spec.visual.global_.azimuth = 132
  spec.visual.global_.elevation = -24

  # Defaults matching mujoco_asset_standards.md (groups 2, 3, 4).
  spec.default.geom.condim = 6
  spec.default.geom.friction = [0.6, 0.005, 0.005]
  spec.default.geom.solref = [0.01, 1.0]
  spec.default.geom.margin = 0.0

  d_vis = spec.add_default('visual', spec.default)
  d_vis.geom.group = 2
  d_vis.geom.contype = 0
  d_vis.geom.conaffinity = 0
  d_vis.geom.density = 0.0
  d_vis.geom.mass = 0.0

  d_col = spec.add_default('collision', spec.default)
  d_col.geom.group = 3
  d_col.geom.contype = 1
  d_col.geom.conaffinity = 1
  d_col.geom.rgba = [0.20, 0.65, 0.85, 0.42]

  d_site = spec.add_default('affordance', spec.default)
  d_site.site.group = 4
  d_site.site.rgba = [0.10, 0.85, 0.55, 0.35]

  spec.add_texture(
      type=mujoco.mjtTexture.mjTEXTURE_SKYBOX,
      builtin=mujoco.mjtBuiltin.mjBUILTIN_GRADIENT,
      rgb1=[0.07, 0.08, 0.10],
      rgb2=[0.02, 0.02, 0.03],
      width=256,
      height=1024,
  )
  spec.add_texture(
      name='lab_floor_tex',
      type=mujoco.mjtTexture.mjTEXTURE_2D,
      builtin=mujoco.mjtBuiltin.mjBUILTIN_CHECKER,
      mark=mujoco.mjtMark.mjMARK_EDGE,
      rgb1=[0.09, 0.10, 0.12],
      rgb2=[0.07, 0.08, 0.10],
      markrgb=[0.18, 0.20, 0.24],
      width=256,
      height=256,
  )
  floor_mat = spec.add_material(
      name='lab_floor_mat', texrepeat=[6, 6], texuniform=True, reflectance=0.06
  )
  floor_mat.textures[mujoco.mjtTextureRole.mjTEXROLE_RGB] = 'lab_floor_tex'
  spec.add_material(
      name='obsidian_granite',
      rgba=[0.09, 0.10, 0.115, 1.0],
      specular=0.35,
      shininess=0.65,
      reflectance=0.08,
  )
  spec.add_material(
      name='anodized_alu',
      rgba=[0.22, 0.24, 0.28, 1.0],
      specular=0.55,
      shininess=0.72,
      metallic=0.78,
      roughness=0.32,
  )
  spec.add_material(
      name='extruded_silver',
      rgba=[0.58, 0.60, 0.64, 1.0],
      specular=0.65,
      shininess=0.75,
      metallic=0.85,
      roughness=0.28,
  )

  world = spec.worldbody
  world.add_light(
      name='key_light',
      pos=[-0.8, -0.9, 1.6],
      dir=[0.4, 0.45, -0.8],
      diffuse=[0.85, 0.84, 0.80],
      specular=[0.4, 0.4, 0.4],
      castshadow=True,
  )
  world.add_light(
      name='rim_light',
      pos=[1.0, 0.9, 1.2],
      dir=[-0.55, -0.5, -0.65],
      diffuse=[0.32, 0.36, 0.44],
      specular=[0.25, 0.25, 0.3],
      castshadow=False,
  )
  world.add_geom(
      name='lab_floor',
      type=mujoco.mjtGeom.mjGEOM_PLANE,
      pos=[0.0, 0.0, -0.84],
      size=[4.0, 4.0, 0.05],
      material='lab_floor_mat',
      contype=1,
      conaffinity=1,
  )

  # ── 1. Optical Granite Bench (top face exactly z = 0.00) ───────────
  bench = world.add_body(name='optical_granite_bench', pos=[0.0, 0.0, 0.0])
  _add_box_pair(
      bench,
      'granite_slab',
      (0.70, 0.40, 0.04),
      (0.0, 0.0, -0.04),
      (0.09, 0.10, 0.115, 1.0),
      d_vis,
      d_col,
      mass=120.0,
      material='obsidian_granite',
  )
  for lx, ly, tag in (
      (-0.62, -0.32, 'fl'),
      (0.62, -0.32, 'fr'),
      (-0.62, 0.32, 'rl'),
      (0.62, 0.32, 'rr'),
  ):
    _add_box_pair(
        bench,
        f'bench_leg_{tag}',
        (0.035, 0.035, 0.38),
        (lx, ly, -0.46),
        (0.18, 0.20, 0.23, 1.0),
        d_vis,
        d_col,
        mass=8.0,
        material='anodized_alu',
    )

  # ── 2. Conveyor Guide Rails & Motorized PCB Inspection Sled ────────
  rails = bench.add_body(name='conveyor_rail_assembly', pos=[-0.08, 0.13, 0.0])
  _add_box_pair(
      rails,
      'conveyor_bed',
      (0.46, 0.075, 0.012),
      (0.0, 0.0, 0.012),
      (0.14, 0.15, 0.18, 1.0),
      d_vis,
      d_col,
      mass=2.6,
      material='anodized_alu',
  )
  for ry, side in ((-0.07, 'front'), (0.07, 'rear')):
    _add_box_pair(
        rails,
        f'guide_rail_{side}',
        (0.46, 0.008, 0.022),
        (0.0, ry, 0.022),
        (0.58, 0.60, 0.64, 1.0),
        d_vis,
        d_col,
        mass=0.7,
        material='extruded_silver',
    )

  sled = rails.add_body(name='pcb_conveyor_sled', pos=[-0.12, 0.0, 0.032])
  sled.add_joint(
      name='pcb_sled_slide',
      type=mujoco.mjtJoint.mjJNT_SLIDE,
      axis=[1.0, 0.0, 0.0],
      range=[-0.28, 0.38],
      damping=8.0,
      armature=0.12,
  )
  _add_box_pair(
      sled,
      'sled_carrier',
      (0.085, 0.060, 0.008),
      (0.0, 0.0, 0.0),
      (0.24, 0.26, 0.30, 1.0),
      d_vis,
      d_col,
      mass=0.45,
      material='anodized_alu',
  )
  _add_box_pair(
      sled,
      'pcb_board',
      (0.072, 0.048, 0.002),
      (0.0, 0.0, 0.010),
      (0.06, 0.30, 0.19, 1.0),
      d_vis,
      d_col,
      mass=0.06,
  )
  _add_box_pair(
      sled,
      'pcb_ic_package',
      (0.016, 0.016, 0.0025),
      (-0.012, 0.0, 0.0145),
      (0.09, 0.09, 0.10, 1.0),
      d_vis,
      d_col,
      mass=0.01,
  )
  sled.add_site(
      d_site,
      name='pcb_inspection_target',
      pos=[0.0, 0.0, 0.018],
      size=[0.015],
  )

  # ── 3. Extruded Aluminum SMT Optical Inspection Gantry ─────────────
  gantry = bench.add_body(name='smt_inspection_gantry', pos=[-0.08, 0.13, 0.0])
  for py, side in ((-0.21, 'front'), (0.21, 'rear')):
    _add_box_pair(
        gantry,
        f'gantry_pillar_{side}',
        (0.022, 0.022, 0.22),
        (0.0, py, 0.22),
        (0.58, 0.60, 0.64, 1.0),
        d_vis,
        d_col,
        mass=1.8,
        material='extruded_silver',
    )
  _add_box_pair(
      gantry,
      'gantry_crossbeam',
      (0.026, 0.232, 0.024),
      (0.0, 0.0, 0.44),
      (0.58, 0.60, 0.64, 1.0),
      d_vis,
      d_col,
      mass=2.1,
      material='extruded_silver',
  )

  carriage = gantry.add_body(name='gantry_y_carriage', pos=[0.0, 0.0, 0.395])
  carriage.add_joint(
      name='gantry_y_slide',
      type=mujoco.mjtJoint.mjJNT_SLIDE,
      axis=[0.0, 1.0, 0.0],
      range=[-0.16, 0.16],
      damping=6.0,
      armature=0.08,
  )
  _add_box_pair(
      carriage,
      'carriage_block',
      (0.036, 0.044, 0.022),
      (0.0, 0.0, 0.0),
      (0.18, 0.20, 0.24, 1.0),
      d_vis,
      d_col,
      mass=0.65,
      material='anodized_alu',
  )

  cam_head = carriage.add_body(name='optical_camera_head', pos=[0.0, 0.0, -0.095])
  cam_head.add_joint(
      name='camera_z_slide',
      type=mujoco.mjtJoint.mjJNT_SLIDE,
      axis=[0.0, 0.0, 1.0],
      range=[-0.07, 0.05],
      damping=4.0,
      armature=0.05,
  )
  _add_box_pair(
      cam_head,
      'camera_housing',
      (0.034, 0.046, 0.032),
      (0.0, 0.0, 0.0),
      (0.11, 0.12, 0.14, 1.0),
      d_vis,
      d_col,
      mass=0.42,
      material='anodized_alu',
  )
  cam_head.add_geom(
      d_vis,
      name='optical_ring_light_visual',
      type=mujoco.mjtGeom.mjGEOM_CYLINDER,
      pos=[0.0, 0.0, -0.036],
      size=[0.028, 0.005],
      rgba=[0.88, 0.92, 0.98, 1.0],
  )
  cam_head.add_site(
      d_site,
      name='camera_fov_origin',
      pos=[0.0, 0.0, -0.042],
      size=[0.012],
  )

  # ── 4. Three Real-World Calibrated Edge Compute Boards ─────────────
  for key, info in BOARD_SPECS.items():
    dx, dy, dz = info['dims']
    bx, by, bz = info['pos']
    board = bench.add_body(name=key, pos=[bx, by, bz])
    base_h = max(0.006, dz * 0.28)
    sink_h = max(0.008, dz - base_h)
    _add_box_pair(
        board,
        f'{key}_pcb',
        (dx / 2.0, dy / 2.0, base_h / 2.0),
        (0.0, 0.0, base_h / 2.0),
        info['pcb_rgba'],
        d_vis,
        d_col,
        mass=info['mass'] * 0.4,
    )
    _add_box_pair(
        board,
        f'{key}_heatsink',
        (dx * 0.42, dy * 0.42, sink_h / 2.0),
        (0.0, 0.0, base_h + sink_h / 2.0),
        info['sink_rgba'],
        d_vis,
        d_col,
        mass=info['mass'] * 0.6,
        material='anodized_alu',
    )
    # Discrete fin ribs for Jetson Orin industrial silhouette
    if key == 'jetson_agx_orin':
      for fi in range(-2, 3):
        board.add_geom(
            d_vis,
            name=f'{key}_fin_{fi+2}_visual',
            type=mujoco.mjtGeom.mjGEOM_BOX,
            size=[dx * 0.42, 0.003, 0.004],
            pos=[0.0, fi * 0.018, dz + 0.004],
            rgba=[0.12, 0.13, 0.15, 1.0],
        )
    board.add_site(
        d_site,
        name=f'{key}_led_site',
        pos=[dx * 0.36, -dy * 0.36, base_h + 0.004],
        size=[0.006],
        rgba=[0.08, 0.48, 0.33, 0.85],
    )

  # ── 5. Hinged Dual-Blade Slot A/B Field Enclosure (hollow walls) ───
  enc = bench.add_body(name='field_enclosure', pos=[0.46, 0.13, 0.0])
  wall_t = 0.010
  eh_x, eh_y, eh_z = 0.13, 0.11, 0.07
  _add_box_pair(
      enc,
      'enc_floor',
      (eh_x, eh_y, wall_t / 2.0),
      (0.0, 0.0, wall_t / 2.0),
      (0.16, 0.17, 0.20, 1.0),
      d_vis,
      d_col,
      mass=1.1,
      material='anodized_alu',
  )
  _add_box_pair(
      enc,
      'enc_wall_front',
      (eh_x, wall_t / 2.0, eh_z),
      (0.0, -eh_y + wall_t / 2.0, eh_z),
      (0.18, 0.20, 0.23, 1.0),
      d_vis,
      d_col,
      mass=0.45,
      material='anodized_alu',
  )
  _add_box_pair(
      enc,
      'enc_wall_rear',
      (eh_x, wall_t / 2.0, eh_z),
      (0.0, eh_y - wall_t / 2.0, eh_z),
      (0.18, 0.20, 0.23, 1.0),
      d_vis,
      d_col,
      mass=0.45,
      material='anodized_alu',
  )
  _add_box_pair(
      enc,
      'enc_wall_left',
      (wall_t / 2.0, eh_y - wall_t, eh_z),
      (-eh_x + wall_t / 2.0, 0.0, eh_z),
      (0.18, 0.20, 0.23, 1.0),
      d_vis,
      d_col,
      mass=0.40,
      material='anodized_alu',
  )
  _add_box_pair(
      enc,
      'enc_wall_right',
      (wall_t / 2.0, eh_y - wall_t, eh_z),
      (eh_x - wall_t / 2.0, 0.0, eh_z),
      (0.18, 0.20, 0.23, 1.0),
      d_vis,
      d_col,
      mass=0.40,
      material='anodized_alu',
  )
  # Dual blades inside the hollow enclosure cavity (Slot A = baseline, Slot B = canary).
  _add_box_pair(
      enc,
      'slot_a_blade',
      (0.085, 0.032, 0.036),
      (0.0, -0.042, 0.048),
      (0.08, 0.36, 0.24, 1.0),
      d_vis,
      d_col,
      mass=0.35,
  )
  _add_box_pair(
      enc,
      'slot_b_blade',
      (0.085, 0.032, 0.036),
      (0.0, 0.042, 0.048),
      (0.32, 0.30, 0.26, 1.0),
      d_vis,
      d_col,
      mass=0.35,
  )
  enc.add_site(
      d_site,
      name='slot_a_led_site',
      pos=[-0.09, -0.042, 0.088],
      size=[0.010],
      rgba=[0.08, 0.58, 0.36, 0.85],
  )
  enc.add_site(
      d_site,
      name='slot_b_led_site',
      pos=[-0.09, 0.042, 0.088],
      size=[0.010],
      rgba=[0.50, 0.52, 0.56, 0.65],
  )

  # Articulated hinged top lid pivoting at the rear top edge (y = +eh_y, z = 2*eh_z)
  lid = enc.add_body(name='enclosure_lid', pos=[0.0, eh_y, 2.0 * eh_z])
  lid.add_joint(
      name='enclosure_lid_hinge',
      type=mujoco.mjtJoint.mjJNT_HINGE,
      axis=[-1.0, 0.0, 0.0],
      range=[0.0, 1.85],
      damping=0.65,
      armature=0.025,
  )
  _add_box_pair(
      lid,
      'enc_lid_panel',
      (eh_x, eh_y, wall_t / 2.0),
      (0.0, -eh_y, wall_t / 2.0),
      (0.24, 0.26, 0.30, 1.0),
      d_vis,
      d_col,
      mass=0.65,
      material='extruded_silver',
  )

  # ── 6. Position Actuators ──────────────────────────────────────────
  for name, joint, kp, ctrlrange in (
      ('pcb_sled_act', 'pcb_sled_slide', 85.0, [-0.28, 0.38]),
      ('gantry_y_act', 'gantry_y_slide', 90.0, [-0.16, 0.16]),
      ('camera_z_act', 'camera_z_slide', 80.0, [-0.07, 0.05]),
      ('enclosure_lid_act', 'enclosure_lid_hinge', 28.0, [0.0, 1.85]),
  ):
    act = spec.add_actuator(
        name=name,
        target=joint,
        trntype=mujoco.mjtTrn.mjTRN_JOINT,
    )
    act.set_to_position(kp=kp)
    act.ctrlrange = ctrlrange
    act.ctrllimited = True

  return spec


class SimPlugin(plugin.SimPlugin):
  """Steps the physical bench twin and drives the Slot A/B watchdog model."""

  conveyor_speed: float = 0.35
  ambient_temp_c: float = 24.0
  workload_pct: float = 65.0
  lid_target_rad: float = 0.55
  auto_scan: bool = True
  selected_board: str = 'jetson_agx_orin'

  active_slot: str = 'A'
  slot_a_tag: str = 'defect-detector:v2.3-trt'
  slot_b_tag: str = 'idle'
  watchdog_state: str = 'HEALTHY'
  batch_size: int = 4
  degrade_action: str = 'none'
  trigger_reason: str = ''
  kl_divergence: float = 0.018
  p95_override_ms: float | None = None
  fault_active: str = 'none'
  last_rollback_ms: float = 294.0
  rollback_started_at: float | None = None
  board_temps: dict[str, float] | None = None
  board_ram: dict[str, float] | None = None
  spec: mujoco.MjSpec | None = None

  def _init_silicon_state(self) -> None:
    self.board_temps = {
        'jetson_agx_orin': 44.0,
        'rpi5_hailo': 41.0,
        'rock5b_rk3588': 39.5,
    }
    self.board_ram = {
        'jetson_agx_orin': 34.0,
        'rpi5_hailo': 28.0,
        'rock5b_rk3588': 31.0,
    }
    self.active_slot = 'A'
    self.slot_b_tag = 'idle'
    self.watchdog_state = 'HEALTHY'
    self.batch_size = 4
    self.degrade_action = 'none'
    self.trigger_reason = ''
    self.kl_divergence = 0.018
    self.p95_override_ms = None
    self.fault_active = 'none'
    self.rollback_started_at = None

  @messages.handler
  def on_load_model(self, event: messages.LoadModelEvent) -> bool:
    if event.path:
      return False
    if self.board_temps is None:
      self._init_silicon_state()
    self.spec = build_bench_spec()
    self.handle.set_model(self.spec)
    return True

  @messages.handler
  def on_post_model(self, event: messages.PostModelEvent) -> None:
    del event
    if self.board_temps is None:
      self._init_silicon_state()

  @messages.handler
  def on_reset(self, event: messages.ResetEvent) -> None:
    del event
    self._init_silicon_state()

  @messages.handler
  def on_hot_reload(self, event: messages.HotReloadEvent) -> None:
    if self in event.plugins:
      self.handle.reload()

  @messages.handler
  def on_bench_config(self, snapshot: user_messages.BenchConfig) -> None:
    self.conveyor_speed = snapshot.conveyor_speed
    self.ambient_temp_c = snapshot.ambient_temp_c
    self.workload_pct = snapshot.workload_pct
    self.lid_target_rad = snapshot.lid_target_rad
    self.auto_scan = snapshot.auto_scan
    self.selected_board = snapshot.selected_board

  @messages.handler
  def on_deploy_canary(self, event: user_messages.DeployCanaryEvent) -> None:
    self.slot_b_tag = event.model_tag
    self.active_slot = 'B'
    self.watchdog_state = 'CANARY'
    self.fault_active = 'none'
    self.kl_divergence = 0.029

  @messages.handler
  def on_fault_inject(self, event: user_messages.FaultInjectEvent) -> None:
    self.fault_active = event.fault_kind
    if self.slot_b_tag == 'idle':
      self.slot_b_tag = 'defect-detector:v2.4-canary'
      self.active_slot = 'B'
    if event.fault_kind == 'kl_drift':
      self.kl_divergence = max(WATCHDOG_THRESHOLDS['kl_alert'] + 0.12, 0.82)
    elif event.fault_kind == 'thermal_spike':
      if self.board_temps is not None:
        self.board_temps[self.selected_board] = max(
            self.board_temps.get(self.selected_board, 45.0), 89.5
        )
    elif event.fault_kind == 'oom_fault':
      if self.board_ram is not None:
        self.board_ram[self.selected_board] = 94.2
    elif event.fault_kind == 'latency_breach':
      self.p95_override_ms = 168.0
    self.watchdog_state = 'ROLLING_BACK'
    self.rollback_started_at = None

  @messages.handler
  def on_manual_rollback(self, event: user_messages.ManualRollbackEvent) -> None:
    del event
    self.watchdog_state = 'ROLLING_BACK'
    self.rollback_started_at = None

  @messages.handler
  def on_bake(self, event: user_messages.BakeEvent) -> None:
    del event
    if self.spec is None:
      return
    with open(SCENE_XML, 'w', encoding='utf-8') as f:
      f.write(self.spec.to_xml())
    self.handle.dispatch(messages.LoadModelEvent(path=SCENE_XML))

  @messages.handler
  def on_pre_step(self, event: messages.PreStepEvent) -> None:
    data = event.data
    t = float(data.time)
    if self.auto_scan:
      omega = max(0.05, self.conveyor_speed) * 1.4
      data.ctrl[0] = 0.05 + 0.25 * math.sin(omega * t)
      data.ctrl[1] = 0.04 * math.sin(omega * 2.0 * t)
      data.ctrl[2] = -0.02 + 0.018 * math.cos(omega * 1.5 * t)
    data.ctrl[3] = self.lid_target_rad

  @messages.handler
  def on_post_step(self, event: messages.PostStepEvent) -> None:
    model, data = event.model, event.data
    dt = float(model.opt.timestep)
    t = float(data.time)
    if self.board_temps is None or self.board_ram is None:
      self._init_silicon_state()

    # Complete automatic 294 ms Slot B -> Slot A watchdog rollback.
    if self.watchdog_state == 'ROLLING_BACK':
      if self.rollback_started_at is None:
        self.rollback_started_at = t
      elif (t - self.rollback_started_at) >= 0.294:
        self.last_rollback_ms = round((t - self.rollback_started_at) * 1000.0, 1)
        self.active_slot = 'A'
        self.watchdog_state = 'ROLLED_BACK'
        self.fault_active = 'none'
        self.kl_divergence = 0.019
        self.p95_override_ms = None
        self.rollback_started_at = None

    load_frac = max(0.05, min(1.0, self.workload_pct / 100.0))
    rows: list[user_messages.BoardTelemetry] = []
    sel_batch = 4
    sel_degrade = 'none'
    sel_reason = ''
    for key, info in BOARD_SPECS.items():
      cur_temp = step_thermal_rc(
          self.board_temps[key],
          self.ambient_temp_c,
          info['power_w'],
          info['thermal_r'],
          info['thermal_tau_s'],
          load_frac,
          dt,
      )
      self.board_temps[key] = cur_temp

      throttle = 1.0
      if cur_temp > 82.0:
        throttle = max(0.62, 1.0 - (cur_temp - 82.0) * 0.035)
      fps = info['base_fps'] * (0.85 + 0.15 * load_frac) * throttle
      latency_ms = info['base_latency_ms'] / max(0.5, throttle)
      p95_ms = self.p95_override_ms if (self.p95_override_ms is not None and key == self.selected_board) else latency_ms * 1.18
      ram_target = 26.0 + 36.0 * load_frac if key == 'jetson_agx_orin' else 22.0 + 30.0 * load_frac
      if self.fault_active != 'oom_fault' or key != self.selected_board:
        self.board_ram[key] += (ram_target - self.board_ram[key]) * (dt / 1.5)
      verdict = evaluate_watchdog_decision(
          kl_score=self.kl_divergence if key == self.selected_board else 0.019,
          temp_c=cur_temp,
          mem_used_pct=self.board_ram[key],
          p95_latency_ms=p95_ms,
      )
      if key == self.selected_board:
        sel_batch = verdict.recommended_batch_size
        sel_degrade = verdict.degrade_action
        sel_reason = verdict.reason
        if verdict.should_rollback and self.watchdog_state not in ('ROLLING_BACK', 'ROLLED_BACK'):
          self.watchdog_state = 'ROLLING_BACK'
          self.rollback_started_at = None
        elif verdict.status == 'warning' and self.watchdog_state in ('HEALTHY', 'CANARY'):
          self.watchdog_state = 'DEGRADED'
      rows.append(
          user_messages.BoardTelemetry(
              board_key=key,
              label=info['label'],
              runtime=info['runtime'],
              temp_c=round(cur_temp, 1),
              ram_pct=round(self.board_ram[key], 1),
              fps=round(fps, 1),
              latency_ms=round(latency_ms, 2),
              power_w=round(info['power_w'] * (0.55 + 0.45 * load_frac), 1),
              batch_size=verdict.recommended_batch_size,
              degrade_action=verdict.degrade_action,
          )
      )
    self.batch_size = sel_batch
    self.degrade_action = sel_degrade
    self.trigger_reason = sel_reason

    sled_adr = int(model.joint('pcb_sled_slide').qposadr[0])
    lid_adr = int(model.joint('enclosure_lid_hinge').qposadr[0])
    self.handle.send_to_viewer(
        user_messages.BenchTelemetry(
            sim_time=t,
            active_slot=self.active_slot,
            slot_a_tag=self.slot_a_tag,
            slot_b_tag=self.slot_b_tag,
            watchdog_state=self.watchdog_state,
            batch_size=self.batch_size,
            degrade_action=self.degrade_action,
            trigger_reason=self.trigger_reason,
            kl_divergence=round(self.kl_divergence, 3),
            last_rollback_ms=self.last_rollback_ms,
            fault_active=self.fault_active,
            conveyor_x=float(data.qpos[sled_adr]),
            lid_angle_rad=float(data.qpos[lid_adr]),
            boards=tuple(rows),
        )
    )
