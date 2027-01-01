<div align="center">
  <img src="https://raw.githubusercontent.com/Raghunath2604/Raghunath2604-mlops-dev/main/brand/logo-128-dark.svg" width="96" alt="mlopsde.me logo" />
  <h1>mlopsde.me</h1>
  <p><strong>Compile once. Atomic A/B rollback at the model layer.</strong> Offline-first Edge AI control plane, Python SDK/CLI, and static Go runtime (<code>v0.8.1</code>) with Ed25519-signed <code>BSDIFF40</code> deltas, driver ABI gating, and local watchdog rollback.</p>

  <a href="https://mlopsde.me"><img src="https://img.shields.io/badge/Website-mlopsde.me-C2410C?style=flat-square" alt="Website" /></a>
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.1"><img src="https://img.shields.io/badge/Release-v0.8.1-111214?style=flat-square" alt="Release v0.8.1" /></a>
  <a href="https://pypi.org/project/mlops-dev/"><img src="https://img.shields.io/pypi/v/mlops-dev?style=flat-square" alt="PyPI" /></a>
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/actions"><img src="https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white" alt="CI" /></a>
  <a href="https://discord.gg/Tb47N9NaPk"><img src="https://img.shields.io/badge/Discord-Community-5865F2?style=flat-square&logo=discord&logoColor=white" alt="Discord" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-blue?style=flat-square" alt="License" /></a>
</div>

---

## Quick Install

Install the static CGO-free Go edge agent (`v0.8.1` — `linux/arm64`, `linux/amd64`, `linux/arm`, `darwin/arm64`, `windows/amd64`, immutable GitHub Releases verified via `SHA256SUMS.txt` & CycloneDX 1.5 SBOM):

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
    <img src="docs/assets/architecture-dynamic.svg" alt="mlopsde.me v0.8.1 dynamic system architecture" width="100%" />
  </a>
</p>

- **Interactive 6-Step Live Flow Runner:** [https://mlopsde.me/workflow](https://mlopsde.me/workflow)
- **Try Without Hardware (Zero Login):**
  - **3D Edge Bench Twin (MuJoCo Live):** [Launch `bench_twin.xml` in browser ↗](https://live.mujoco.org/?model=https://mlopsde.me/dl/bench_twin.xml)
  - **Interactive Perception & Watchdog Probe:** [https://mlopsde.me/playground](https://mlopsde.me/playground)
  - **Real `linux/arm64` QEMU Agent + OTA + Rollback CI:** [`.github/workflows/test.yml`](.github/workflows/test.yml) (runs the compiled `mlops-agent-linux-arm64` binary under `docker/setup-qemu-action@v3` `aarch64` binfmt)
  - **Real Physical-Host E2E Check:** `python scripts/real_host_e2e.py`
  - **10-Pillar Full-Stack E2E Harness:** `python robotics_lab/verify_project_with_twin.py`

- **Animated GIF / Retina PNG:** [architecture-flow.gif](docs/assets/architecture-flow.gif) · [architecture.png](docs/assets/architecture.png) · [canary-workflow.png](docs/assets/canary-workflow.png)

---

## Overview

`mlopsde.me` separates model training from edge fleet operations across heterogeneous hardware targets (**NVIDIA Jetson**, **Hailo-8**, **Rockchip RK3588**, **Intel OpenVINO**, **Apple CoreML**, and **GGUF + LoRA** runtimes). It pairs a Python SDK and multi-tenant control plane with a statically compiled Go daemon (`edge-agent`) that verifies Ed25519 signatures and manages atomic A/B model slots locally.

## Key Components

- **Edge Daemon (`edge-agent/`):** Statically compiled **Go 1.26** binary (`4.5 MB` ARM64 `.tar.gz`, `cgroups v2` resource limits, SQLite WAL offline ring buffer via `modernc.org/sqlite`, Ed25519 signature verification, `BSDIFF40` delta patching with automatic full-artifact fallback, BSP/driver ABI probing, and atomic A/B rollback across `slots/{A,B}`). Verified `99.77%` delta reduction (`105,140 B → 241 B`) on uncompressed host ONNX weights (`7.32%` on zip-compressed `.pt`) and real `linux/arm64` QEMU OTA + rollback in CI; `<300ms` local rollback is the target pending physical field-board CSV logs.
- **Control Plane (`sdk/server/` ↔ `frontend/api/`):** Multi-tenant Flask + Gunicorn/Gevent API backed by Neon PostgreSQL and Redis for model metadata, device heartbeats, Ed25519 OTA signing (`ota_crypto.py`), read-only SQL Copilot (`LIMIT 100`, `2000ms` timeout), billing webhooks (`billing.py`), and append-only SHA-256 audit chains. All 8 server pairs stay byte-identical (enforced in CI).
- **Security & Legal:** [Security Architecture & Scope](https://mlopsde.me/security) · [DPA](https://mlopsde.me/dpa) · [Privacy](https://mlopsde.me/privacy) · [Terms](https://mlopsde.me/terms) · [Refunds](https://mlopsde.me/refunds) · [`security.txt`](https://mlopsde.me/.well-known/security.txt).

## Failure-Boundary Scope & Verification Honesty

`mlopsd` protects the **model & runtime layer** (`slots/{A,B}` atomic swap + pre-download BSP/CUDA/HailoRT/RKNN driver ABI gate + offline SQLite WAL ring buffer + local watchdog rollback). It does **not** manage Linux kernel/rootfs/bootloader A/B partitions (pair with NVIDIA L4T A/B rootfs, Mender, or OSTree for OS recovery). Emulated `linux/arm64` QEMU OTA + rollback runs in CI; physical Jetson / RPi 5 + Hailo-8 / RK3588 CSV logs are currently pending via `scripts/board_proof_check.sh`.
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
│   └── tests/        # SDK & API test suite (84 tests; 117 total incl. frontend/api/tests)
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
