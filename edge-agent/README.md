# mlopsde.me Edge Agent (`mlops-agent`)

Statically compiled, single-binary **Apache 2.0** Go daemon (`<8 MB` UPX-compressed ARM64 / AMD64 binary, `<15 MB` RAM) managed directly by Linux `systemd` (`Type=notify`, `WatchdogSec=15s`).

Never install infrastructure binaries blindly via `curl | sudo bash` — inspect every file in this directory, verify SHA-256 digests, and build reproducibly from source.

## Core Architecture

- **`ota.go` & `slots.go`:** Ed25519 asymmetric signature verification + SHA-256 check prior to applying `bsdiff4` / `zstd --patch-from` binary delta patches across atomic A/B model symlink slots (`slots/{A,B}`). Supports base GGUF/MLC/TensorRT-LLM weights + LoRA adapter hot-swapping (`StageLoraAdapter`).
- **`cgroup.go`:** Linux `cgroups v2` slice enforcement (`memory.max`, `memory.high`, `cpu.max`), `/proc/meminfo` unified-memory OOM preemption (`>=90%`), and `/sys/class/thermal/thermal_zone*/temp` thermal throttling (`>=85°C` critical).
- **`db.go`:** Pure-Go SQLite (`modernc.org/sqlite`) in WAL mode with bounded FIFO ring buffers (`events`, `incidents`, and perceptual-hash deduplicated `hard_examples`) surviving multi-day offline blackouts without SD/eMMC wear-out.
- **`drift.go` & `runtime.go`:** Fixed-point KL-divergence (`0.70` alert), confidence, P95 latency (`150ms`), and crash circuit breaker triggering `<300 ms` deterministic fallback to the previous healthy slot.
- **`probe.go`:** Hardware auto-detector inspecting `/dev/nvhost-ctrl` (Jetson), `/dev/hailo0` (Hailo-8/8L), `/dev/rknpu` (Rockchip RK3588), `/dev/apex_0` (Coral TPU), `/dev/dri/renderD128` (Intel OpenVINO), Apple CoreML, and `llama-server` / `mlc_llm` / `trtllm-build`.

## Reproducible Build & Verification

```bash
cd edge-agent

# Run Go vet and full race-detector test suite
go vet ./...
go test -v -race ./...

# Build reproducible static ARM64 & AMD64 Linux binaries + UPX (<8 MB) + SHA-256 digests
make check-size

# Probe local hardware capabilities without installing or starting a daemon
./dist/mlops-agent-linux-arm64 --probe
```

Check CI build verification in [../.github/workflows/test.yml](../.github/workflows/test.yml).
