<div align="center">
  <img src="https://raw.githubusercontent.com/Raghunath2604/Raghunath2604-mlops-dev/main/brand/logo-128-dark.svg" width="96" alt="mlopsde.me logo" />
  <h1>mlopsde.me</h1>
  <p>Edge MLOps control plane, Python SDK/CLI, and static Go runtime for deploying models to resource-constrained devices.</p>

  <a href="https://pypi.org/project/mlops-dev/"><img src="https://img.shields.io/pypi/v/mlops-dev?style=flat-square" alt="PyPI" /></a>
  <a href="https://www.mlopsde.me"><img src="https://img.shields.io/badge/Website-mlopsde.me-0F172A?style=flat-square" alt="Website" /></a>
  <a href="https://discord.gg/Tb47N9NaPk"><img src="https://img.shields.io/badge/Discord-Community-5865F2?style=flat-square&logo=discord&logoColor=white" alt="Discord" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-blue?style=flat-square" alt="License" /></a>
</div>

---

## Overview

`mlopsde.me` separates model training from edge fleet operations across heterogeneous hardware targets (NVIDIA Jetson, Raspberry Pi / Hailo, Rockchip RK3588, Intel OpenVINO, Apple CoreML). It pairs a Python SDK and Flask control plane with a statically compiled Go daemon (`edge-agent`) that verifies signed updates and manages atomic A/B model slots locally.

## Key Components

- **Edge Daemon (`edge-agent/`):** Statically compiled Go 1.25 binary (`<8 MB` UPX-compressed) with `cgroups v2` resource enforcement, SQLite WAL offline ring buffers (`modernc.org/sqlite`), Ed25519 signature verification, `bsdiff4` / `zstd` delta patching, and local KL-divergence/latency rollback across `slots/{A,B}`.
- **Control Plane (`sdk/server/`):** Multi-tenant Flask + Gunicorn/Gevent API backed by PostgreSQL and Redis for model registry metadata, device heartbeats, and Ed25519 OTA signing (`ota_crypto.py`).
- **Python SDK & CLI (`sdk/mlops_dev/`):** Published as `mlops-dev` on PyPI (`mlops` CLI + `MLOpsClient` / `MLOpsAgent`) for pushing artifacts, triggering fleet rollouts, and checking drift.

## Repository Layout

```text
├── edge-agent/       # Static Go daemon (OTA, cgroups v2, SQLite WAL, drift circuit breaker)
├── sdk/
│   ├── mlops_dev/    # Python SDK & CLI package
│   ├── server/       # Flask control-plane API & OTA crypto
│   └── tests/        # SDK & API tests
├── frontend/         # Static web UI and documentation pages
├── docs/             # Architecture figures & guides
└── start.py          # Local API server entrypoint
```

## Installation & Setup

### Install the Python SDK / CLI

```bash
pip install mlops-dev
```

### Run the Control Plane Locally

```bash
git clone https://github.com/Raghunath2604/Raghunath2604-mlops-dev.git
cd Raghunath2604-mlops-dev
pip install -r requirements.txt
python start.py
```

### Build and Test the Go Edge Agent

```bash
cd edge-agent
go test -v -race ./...
make build
```

## Usage

### CLI

```bash
export MLOPS_API_KEY=your_api_key
mlops status
mlops devices list
mlops deploy defect-detector:v1.0 --target jetson-prod-01
mlops drift report
mlops rollback --to defect-detector:v0.9
```

### Python SDK

```python
import mlops_dev as mlops

client = mlops.Client()
v = client.models.push("./model.onnx", name="defect-detector", tag="v1.0")
client.deployments.create(model_name="defect-detector", tag="v1.0", target="jetson-prod-01")
```

## Documentation

- [Edge Agent Architecture & Build Guide](edge-agent/README.md)
- [Python SDK Reference](sdk/README.md)
- [Deployment Guide](DEPLOY.md)
- [System Architecture Notes](architecture.md) · [Backend Schema](backend-schema.md)

## License

Apache License 2.0 — see [LICENSE](LICENSE).
