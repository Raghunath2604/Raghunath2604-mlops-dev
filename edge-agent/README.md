# mlopsde.me Edge Agent (`mlops-agent`)

Statically compiled, single-binary **Apache 2.0** Go daemon (`<8 MB` UPX-compressed ARM64 / AMD64 binary, `<15 MB` RAM) managed directly by Linux `systemd` (`Type=notify`, `WatchdogSec=15s`).

Never install infrastructure binaries blindly via `curl | sudo bash` — inspect every file in this directory, verify SHA-256 digests, and build reproducibly from source.

## Core Architecture

- **`ota.go` & `slots.go`:** Ed25519 asymmetric signature verification + SHA-256 check prior to applying `bsdiff4` / `zstd --patch-from` binary delta patches across atomic A/B model symlink slots (`slots/{A,B}`). Supports base GGUF/MLC/TensorRT-LLM weights + LoRA adapter hot-swapping (`StageLoraAdapter`).
- **`cgroup.go`:** Linux `cgroups v2` slice enforcement (`memory.max`, `memory.high`, `cpu.max`), `/proc/meminfo` unified-memory OOM preemption (`>=90%`), and `/sys/class/thermal/thermal_zone*/temp` thermal throttling (`>=85°C` critical).
- **`db.go`:** Pure-Go SQLite (`modernc.org/sqlite`) in WAL mode with bounded FIFO ring buffers (`events`, `incidents`, and perceptual-hash deduplicated `hard_examples`) surviving multi-day offline blackouts without SD/eMMC wear-out.
- **`drift.go` & `runtime.go`:** Fixed-point KL-divergence (`0.70` alert), confidence, P95 latency (`150ms`), and crash circuit breaker triggering `<300 ms` deterministic fallback to the previous healthy slot.
- **`probe.go`:** Hardware auto-detector inspecting `/dev/nvhost-ctrl` (Jetson), `/dev/hailo0` (Hailo-8/8L), `/dev/rknpu` (Rockchip RK3588), `/dev/apex_0` (Coral TPU), `/dev/dri/renderD128` (Intel OpenVINO), Apple CoreML, and `llama-server` / `mlc_llm` / `trtllm-build`.
- **`crypto_zero_trust.go` & `attest.go`:** AES-256-GCM model encryption at rest (`MLOPSENC1`), multi-key Ed25519 `TrustedKeyring` with emergency `revoked_kids` revocation, fsynced monotonic anti-rollback version counters, and Linux TPM 2.0 / ATECC608 probe + Ed25519 challenge-response attestation.
- **`fuzz_test.go`:** Native Go fuzz targets (`FuzzApplyBSDiff4Patch`, `FuzzDecryptModelAtRest`).

## Outbound-Only Network Egress Allowlist

No inbound WAN firewall ports are required. Local telemetry binds strictly to loopback (`127.0.0.1:9109`). Allow **outbound TCP 443 only** to:

| Destination | Purpose |
| :--- | :--- |
| `mlopsde.me:443` | Control-plane sync, heartbeats, signed OTA metadata, audit logs |
| `github.com:443` & `release-assets.githubusercontent.com:443` | Optional binary downloads, `SHA256SUMS.txt`, and `sbom.cdx.json` |
| `<your-bucket>.r2.cloudflarestorage.com:443` or `s3.<region>.amazonaws.com:443` | Optional BYO S3/R2 presigned artifact & active-learning transfers |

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
