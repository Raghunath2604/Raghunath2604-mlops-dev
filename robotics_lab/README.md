# mlopsde.me Edge Hardware Bench Twin (`robotics_lab/`)

SI-calibrated MuJoCo physical twin + real control-plane bridge matching both
the silicon benchmarks on `https://mlopsde.me/benchmarks` and the production
watchdog gates in `edge-agent/drift.go` and `edge-agent/cgroup.go`:

| Board | Dimensions (mm) | Runtime | Latency | Throughput | Power |
|---|---|---|---|---|---|
| NVIDIA Jetson AGX Orin 64GB | `110 × 110 × 71.65` | TensorRT 10.0 FP16 | `2.8 ms` | `357 FPS` | `32 W` |
| Raspberry Pi 5 + Hailo-8 | `85 × 56 × 22` | HailoRT HEF INT8 | `6.1 ms` | `163 FPS` | `8.5 W` |
| Radxa ROCK 5B (RK3588) | `100 × 72 × 20` | RKNN-Toolkit2 INT8 | `8.2 ms` | `121 FPS` | `7.2 W` |

**Watchdog parity with `edge-agent`:**
- Graceful `batch 4 → 1` throttle: `Temp >= 78.0°C` or `RAM >= 80%`
- Atomic Slot B → A rollback (`<300 ms`): `Temp >= 85.0°C`, `RAM >= 90%`, `KL >= 0.70`, `Confidence < 0.45`, `P95 > 150 ms`, or `3` consecutive crashes

## Files
- `bench_profile.py` — Pure-Python single source of truth for board specs, thermal RC model, and `edge-agent` watchdog evaluator (zero native DLL dependency).
- `bench_twin_bridge.py` — Real-hardware control-plane bridge (`/v1/agent/register`, `/v1/agent/heartbeat`, `Idempotency-Key`, offline SQLite WAL ring buffer, pull-based canary activation, `<300 ms` rollback reporting).
- `messages.py` — Typed `Snapshot` / `Event` contracts for MuJoCo Studio.
- `sim_plugin.py` — Python-first `MjSpec` builder, thermal RC model, and Slot A/B watchdog plugin.
- `viewer_plugin.py` — Dear ImGui telemetry & fault-injection control panel.
- `bench_twin.xml` — Standalone MJCF scene (also published at `/dl/bench_twin.xml`).

## Running (sanctioned options)

1. **Pure-Python bridge selftest (runs everywhere, incl. Windows):**
   ```bash
   python robotics_lab/bench_twin_bridge.py --selftest
   ```
2. **Stream calibrated telemetry to local control plane (loopback default):**
   ```bash
   MLOPS_API_KEY=<key> python robotics_lab/bench_twin_bridge.py --api-url http://127.0.0.1:8000 --buffer-db bench_queue.db --rounds 3
   ```
   Pass `--allow-remote` only when intentionally targeting an `https://` remote deployment.
3. **Instant browser 3D viewer (zero local DLL install):** Download `https://mlopsde.me/dl/bench_twin.xml` (or `robotics_lab/bench_twin.xml`) and drag it onto **MuJoCo Live** (`https://live.mujoco.org`).
4. **Docker / WSL2 Linux (`studiod.py`):**
   ```bash
   python3 -m pip install --upgrade "mujoco>=4.0.1"
   python3 /path/to/studiod.py --workspace_dir=$(pwd)/robotics_lab --trust_workspace_plugins
   ```

## Windows Application Control note
On this Windows host, Smart App Control / Application Control blocks unsigned native binaries in user/temp directories (`mujoco._structs` DLL and `go test` temp binaries). Never bypass Application Control policies. Use `--selftest`, `pytest sdk/tests/test_bench_twin_e2e.py`, MuJoCo Live, or Docker/WSL2 Linux for full native execution.
