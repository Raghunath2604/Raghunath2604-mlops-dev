# mlopsde.me Edge Hardware Bench Twin (`robotics_lab/`)

SI-calibrated MuJoCo physical twin of the `mlopsde.me` test bench, matching the
silicon latency/throughput profiles published on `https://mlopsde.me/benchmarks`:

| Board | Dimensions (mm) | Runtime | Latency | Throughput | Power |
|---|---|---|---|---|---|
| NVIDIA Jetson AGX Orin 64GB | `110 × 110 × 71.65` | TensorRT 10.0 FP16 | `2.8 ms` | `357 FPS` | `32 W` |
| Raspberry Pi 5 + Hailo-8 | `85 × 56 × 22` | HailoRT HEF INT8 | `6.1 ms` | `163 FPS` | `8.5 W` |
| Radxa ROCK 5B (RK3588) | `100 × 72 × 20` | RKNN-Toolkit2 INT8 | `8.2 ms` | `121 FPS` | `7.2 W` |

Also models an extruded-aluminum **SMT optical inspection gantry** (Y/Z slides),
motorized **PCB conveyor sled**, and a hollow **hinged dual-blade Slot A/B field
enclosure** with a `294 ms` thermal/RAM/KL-drift watchdog rollback loop.

## Files
- `messages.py` — Typed `Snapshot` / `Event` contracts (`BenchConfig`, `FaultInjectEvent`, `BenchTelemetry`, ...).
- `sim_plugin.py` — Python-first `MjSpec` builder, thermal RC model, and Slot A/B watchdog plugin.
- `viewer_plugin.py` — Dear ImGui telemetry & fault-injection control panel.
- `bench_twin.xml` — Standalone MJCF scene for instant browser loading.

## Running (3 sanctioned options)

1. **Instant browser viewer (zero local DLL install):** Drag `bench_twin.xml` onto **MuJoCo Live** (`https://live.mujoco.org`).
2. **Docker / WSL2 Linux (`studiod.py`):**
   ```bash
   python3 -m pip install --upgrade "mujoco>=4.0.1"
   python3 /path/to/studiod.py --workspace_dir=$(pwd)/robotics_lab --trust_workspace_plugins
   ```
3. **Windows host:** If Windows Smart App Control / Application Control blocks `mujoco`'s native DLL (`ImportError: DLL load failed while importing _structs: An Application Control policy has blocked this file`), allow-list the package in your OS security settings before launching `studiod.py`. Never bypass Application Control policies.

## Verification note
Syntax (`py_compile`) and XML well-formedness (`xml.etree.ElementTree`) are verified on this host. Live physics stepping (`mj_step` / `studiod.py`) was **not** executed locally on Windows because Application Control blocked `mujoco==4.2.0`'s `_structs` DLL.
