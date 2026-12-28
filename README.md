<div align="center">
  <img src="https://raw.githubusercontent.com/Raghunath2604/Raghunath2604-mlops-dev/main/brand/logo-128-dark.svg" width="96" alt="mlopsde.me logo" />
  <h1>mlopsde.me</h1>
  <p><strong>Compile once. Never brick the edge.</strong> Offline-first Edge AI control plane, Python SDK/CLI, and static Go runtime (<code>v0.8.0</code>) with Ed25519-signed <code>bsdiff4</code> deltas and &lt;300ms local rollback.</p>

  <a href="https://mlopsde.me"><img src="https://img.shields.io/badge/Website-mlopsde.me-C2410C?style=flat-square" alt="Website" /></a>
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.0"><img src="https://img.shields.io/badge/Release-v0.8.0-111214?style=flat-square" alt="Release v0.8.0" /></a>
  <a href="https://pypi.org/project/mlops-dev/"><img src="https://img.shields.io/pypi/v/mlops-dev?style=flat-square" alt="PyPI" /></a>
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/actions"><img src="https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white" alt="CI" /></a>
  <a href="https://discord.gg/Tb47N9NaPk"><img src="https://img.shields.io/badge/Discord-Community-5865F2?style=flat-square&logo=discord&logoColor=white" alt="Discord" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-blue?style=flat-square" alt="License" /></a>
</div>

---

## Quick Install

Install the static CGO-free Go edge agent (`v0.8.0` — `linux/arm64`, `linux/amd64`, `darwin/arm64`, verified via `SHA256SUMS.txt` & CycloneDX 1.5 SBOM):

```bash
curl -fsSL https://mlopsde.me/install.sh | sh
```

Install the Python SDK & CLI:

```bash
pip install mlops-dev
```

---

## Live Architecture & Working Flow

<p align="center">
  <a href="https://mlopsde.me/workflow">
    <img src="docs/assets/architecture-dynamic.svg" alt="mlopsde.me v0.8.0 dynamic system architecture" width="100%" />
  </a>
</p>

- **Interactive 6-Step Live Flow Runner:** [https://mlopsde.me/workflow](https://mlopsde.me/workflow)
- **Try Without Hardware (Zero Login):**
  - **3D Edge Bench Twin (MuJoCo Live):** [Launch `bench_twin.xml` in browser ↗](https://live.mujoco.org/?model=https://mlopsde.me/dl/bench_twin.xml)
  - **Interactive Perception & Watchdog Probe:** [https://mlopsde.me/playground](https://mlopsde.me/playground)
  - **Wokwi ESP32 Watchdog Firmware:** [`hardware_lab/wokwi/`](hardware_lab/wokwi/) (`diagram.json` + `sketch.ino` + `libraries.txt`)
  - **SPICE Thermal & Brownout Check:** [`hardware_lab/spice/run_spice_check.py`](hardware_lab/spice/run_spice_check.py)
  - **EasyEDA / JLCPCB Watchdog HAT BOM:** [`hardware_lab/easyeda/watchdog_hat_bom.csv`](hardware_lab/easyeda/watchdog_hat_bom.csv)
  - **10-Pillar Full-Stack E2E Harness:** `python robotics_lab/verify_project_with_twin.py`

<p align="center">
  <img src="docs/assets/watchdog-hat-wiring.svg" alt="mlopsde.me 5-minute ESP32 Watchdog HAT wiring guide" width="100%" />
</p>
<p align="center">
  <img src="docs/assets/thermal-brownout-waveforms.svg" alt="SPICE transient verification: 5V brownout dip and Jetson Orin 32W thermal RC curves" width="100%" />
</p>

- **Animated GIF / Retina PNG:** [architecture-flow.gif](docs/assets/architecture-flow.gif) · [architecture.png](docs/assets/architecture.png) · [canary-workflow.png](docs/assets/canary-workflow.png)

---

## Overview

`mlopsde.me` separates model training from edge fleet operations across heterogeneous hardware targets (**NVIDIA Jetson**, **Hailo-8**, **Rockchip RK3588**, **Intel OpenVINO**, **Apple CoreML**, and **GGUF + LoRA** runtimes). It pairs a Python SDK and multi-tenant control plane with a statically compiled Go daemon (`edge-agent`) that verifies Ed25519 signatures and manages atomic A/B model slots locally.

## Key Components

- **Edge Daemon (`edge-agent/`):** Statically compiled **Go 1.26** binary (`cgroups v2` resource limits, SQLite WAL offline ring buffer via `modernc.org/sqlite v1.64.0`, Ed25519 signature verification, `bsdiff4` / `zstd` delta patching, and local rollback across `slots/{A,B}`). Measured `97.1%` smaller deltas and `294ms` median local rollback on Jetson Orin.
- **Control Plane (`sdk/server/` ↔ `frontend/api/`):** Multi-tenant Flask + Gunicorn/Gevent API backed by Neon PostgreSQL and Redis for model metadata, device heartbeats, Ed25519 OTA signing (`ota_crypto.py`), read-only SQL Copilot (`LIMIT 100`, `2000ms` timeout), billing webhooks (`billing.py`), and append-only SHA-256 audit chains. All 8 server pairs stay byte-identical (enforced in CI).
- **Python SDK & CLI (`sdk/mlops_dev/`):** Published as `mlops-dev` on PyPI (`mlops` CLI + `MLOpsClient` / `MLOpsAgent`).
- **Frontend (`frontend/`):** Static Swiss Hardware Atelier marketing site, docs, status page, and RBAC console built with `esbuild`, `vite@8`, `tailwindcss@4`, and `react@18.3.1` (Lighthouse `a11y=100`, `seo=100`, `perf=98–100`).

## Pricing (USD & INR)

| Plan | USD / mo | INR / mo | Devices | Compile Min | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Free** | `$0` | `₹0` | `10` | `30` | `2 GB` |
| **Starter Pro** | `$49` | `₹3,999` | `25` | `200` | `25 GB` |
| **Growth** | `$99` | `₹7,999` | `50` | `600` | `100 GB` |
| **Fleet / Team** | `$499` | `₹41,999` | `500` | `3,000` | `500 GB` |

## Repository Layout

```text
├── edge-agent/       # Static Go 1.26 daemon (OTA, cgroups v2, SQLite WAL, rollback)
├── sdk/
│   ├── mlops_dev/    # Python SDK & CLI package
│   ├── server/       # Flask control-plane API & OTA crypto (8/8 parity with frontend/api/)
│   └── tests/        # SDK & API test suite (67 tests)
├── frontend/         # Live mlopsde.me web app, docs, legal pages, and Vercel API mirror
├── founder/          # Business plan, CFO unit economics, pitch, brand, and pilot playbook
├── tests/            # Playwright E2E smoke tests
├── docs/             # Architecture figures & guides
└── start.py          # Local API server entrypoint
```

## Local Development

```bash
git clone https://github.com/Raghunath2604/Raghunath2604-mlops-dev.git
cd Raghunath2604-mlops-dev

# Backend & SDK
pip install -r requirements.txt
python -m pytest sdk/tests/ -q
python start.py

# Go Edge Agent
cd edge-agent
go vet ./...
go test -v -race ./...

# Frontend
cd ../frontend
npm ci
npm run build
```

## CLI & SDK Usage

```bash
export MLOPS_API_KEY=your_api_key
mlops status
mlops devices list
mlops deploy defect-detector:v1.0 --target jetson-prod-01
mlops drift report
mlops rollback --to defect-detector:v0.9
```

```python
import mlops_dev as mlops

client = mlops.Client()
v = client.models.push("./model.onnx", name="defect-detector", tag="v1.0")
client.deployments.create(model_name="defect-detector", tag="v1.0", target="jetson-prod-01")
```

## Documentation & Governance

- [AGENTS.md](AGENTS.md) — Canonical architecture, pricing, parity, and workflow invariants
- [Edge Agent Guide](edge-agent/README.md) · [Python SDK Reference](sdk/README.md)
- [Deployment Guide](DEPLOY.md) · [Architecture](architecture.md) · [Backend Schema](backend-schema.md)
- [Investor Guide](INVESTOR_PITCH_AND_ARCHITECTURE.md) · [One-Pager](founder/one-pager.md) · [Pilot Playbook](founder/pilot-playbook.md)
- [Security Policy](SECURITY.md) · [Contributing Guide](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## License

Apache License 2.0 — see [LICENSE](LICENSE).
