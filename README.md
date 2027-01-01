<p align="center">
  <img src="frontend/icon-192.png" width="76" height="76" alt="mlopsde.me logo" />
</p>

<h1 align="center">mlopsde.me</h1>

<p align="center">
  Offline-first release control plane, Python SDK, and static Apache 2.0 Go agent for physical AI fleets.
</p>

<p align="center">
  <a href="https://mlopsde.me">Website</a> ·
  <a href="https://mlopsde.me/docs">Docs</a> ·
  <a href="https://mlopsde.me/vs-balena">Compare</a> ·
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.1">Release v0.8.1</a> ·
  <a href="https://pypi.org/project/mlops-dev/">PyPI</a> ·
  <a href="https://discord.gg/Tb47N9NaPk">Discord</a>
</p>

<p align="center">
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Raghunath2604/Raghunath2604-mlops-dev/test.yml?branch=staging&label=CI&style=flat-square" alt="CI Status" /></a>
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.1"><img src="https://img.shields.io/badge/release-v0.8.1-0F1015?style=flat-square" alt="Release v0.8.1" /></a>
  <a href="https://pypi.org/project/mlops-dev/"><img src="https://img.shields.io/pypi/v/mlops-dev?style=flat-square&color=FD562A" alt="PyPI Version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-2563EB?style=flat-square" alt="Apache 2.0 License" /></a>
</p>

---

**mlopsde.me** is a software-only control plane and static Go runtime (`~4.5 MB` ARM64 `.tar.gz`) for deploying, verifying, and rolling back ML models on edge hardware you already own — **NVIDIA Jetson**, **Raspberry Pi 5 + Hailo-8**, **Rockchip RK3588**, **Intel OpenVINO**, **Apple Silicon (CoreML)**, and **x86_64 IPCs**.

> Active domain: **`mlopsde.me`** (planned 2028 migration to **`mlopsdev.com`**).

---

## Quickstart

### 1. Install the Edge Agent

Verify checksums in [`SHA256SUMS.txt`](https://mlopsde.me/dl/SHA256SUMS.txt) or install directly on Linux (`arm64`, `amd64`, `arm`) / macOS (`arm64`):

```bash
curl -fsSL https://mlopsde.me/install.sh | sh
```

### 2. Install the Python SDK & Deploy a Model

```bash
pip install mlops-dev
export MLOPS_API_KEY="mlops_live_..."

# Check fleet status & push a model
mlops status
mlops deploy defect-detector:v1.0 --target jetson-prod-01

# Instant rollback if something regresses
mlops rollback --to defect-detector:v0.9
```

```python
import mlops_dev as mlops

client = mlops.Client()
client.models.push("./model.onnx", name="defect-detector", tag="v1.0")
client.deployments.create(model_name="defect-detector", tag="v1.0", target="jetson-prod-01")
```

---

## Architecture

<p align="center">
  <a href="https://mlopsde.me/workflow">
    <img src="docs/assets/architecture-dynamic.svg" alt="mlopsde.me system architecture" width="100%" />
  </a>
</p>

| Layer | Component | Key Capabilities |
| :--- | :--- | :--- |
| **Edge Runtime** | `edge-agent/` (Go 1.26, Apache 2.0) | Atomic `slots/{A,B}` model swaps, pre-download BSP/CUDA/HailoRT/RKNN ABI gate, `BSDIFF40` + `zstd` delta patching, HTTP `Range` resume, `2.5×` disk/inode preflight, timezone maintenance windows, post-swap health hooks, offline `--apply-bundle` air-gap tar/dir updates, zero-trust `MLOPS_LAN_CACHE_URL` pull-through cache, SQLite WAL ring buffer (`500 MB` cap), `cgroups v2` limits. |
| **Zero-Trust Security** | `edge-agent/` + CI | Ed25519 manifest signing, `TrustedKeyring` multi-key rotation & `revoked_kids` revocation, optional `MLOPSENC1` AES-256-GCM encryption at rest, fsynced monotonic anti-rollback counters, TPM 2.0 / ATECC608 probe + PoP attestation, hardened `systemd` unit, outbound TCP `443` only, native Go fuzz targets, CycloneDX 1.5 SBOM + `osv-scanner` + Sigstore SLSA provenance. |
| **Observability** | `edge-agent/` + `sdk/server/` | Fixed-point KL drift & confidence watchdog, `p50`/`p95`/`p99` latency + FPS, loopback Prometheus `GET /metrics`, `GET /diagnostics` NVIDIA Xid fault parser, shadow-mode A/B output diffing, trigger-only active learning (EXIF-stripped), Slack/PagerDuty/generic webhooks. |
| **Control Plane** | `sdk/server/` ↔ `frontend/api/` | Multi-tenant Flask + Neon PostgreSQL API (`8/8` byte-identical parity enforced in CI), Argon2id auth, RBAC, Google/GitHub OAuth 2.0, read-only SQL Copilot (`LIMIT 100`, `2000ms` timeout), append-only SHA-256 hash-chained audit log, Ed25519 compliance evidence packs, Stripe & Razorpay billing code. |
| **Self-Hosted & Tools** | `deploy/` + `scripts/` | Docker Compose, Kubernetes Helm chart (`deploy/helm/mlops-control-plane/`), Balena/Mender inventory migration CLI (`scripts/migrate_from_balena_or_mender.py`), HIL ORT calibration worker (`scripts/compiler_worker.py`). |

---

## Failure-Boundary Scope & Verification Status

We distinguish clearly between what the agent guarantees today and what remains out of scope or pending physical hardware:

| Scope | Status | Details |
| :--- | :--- | :--- |
| **Model & runtime layer (`slots/{A,B}`)** | Protected | Bad downloads, invalid Ed25519/SHA-256, driver ABI mismatches, OOM/thermal spikes, crashes, and failing health hooks roll back locally without cloud connectivity. |
| **OS kernel, rootfs & bootloader** | Out of scope | `mlopsd` manages model/runtime slots, not OS partitions. Pair with NVIDIA L4T A/B rootfs, Mender, or OSTree for OS recovery. See [`mlopsde.me/vs-balena`](https://mlopsde.me/vs-balena). |
| **Automated CI verification** | Passing | `117/117` pytest tests (`84` SDK + `33` API), `8/8` server parity, `go test -race` + UPX (`<8 MB`) + QEMU `arm64` OTA/rollback, native `ubuntu-24.04-arm` runner, `govulncheck`, `gitleaks`, `npm audit`, and `go-licenses` (`MIT`/`BSD-3-Clause`, zero GPL/AGPL). |
| **Physical silicon field CSVs** | Pending | Emulated & native server ARM64 tests pass; physical Jetson Orin / RPi 5 + Hailo-8 / RK3588 thermal, LTE-drop, and power-cut CSV logs remain pending via [`scripts/board_proof_check.sh`](scripts/board_proof_check.sh). |

---

## Pricing

Self-serve plans include explicit limits with no surprise overages (downgrade cleanly anytime; deployed nodes continue running offline). Annual prepay offers 2 months free via invoice.

| Plan | USD / mo | INR / mo | Devices | Compile Min | Storage |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Free** | `$0` | `₹0` | `10` | `30` | `2 GB` |
| **Starter Pro** | `$49` | `₹3,999` | `25` | `200` | `25 GB` |
| **Growth** | `$99` | `₹7,999` | `50` | `600` | `100 GB` |
| **Fleet / Team** | `$499` | `₹41,999` | `500` | `3,000` | `500 GB` |

*Storage overage: `$0.08 / GB`. Live Stripe/Razorpay payment keys are enabled upon commercial launch; see [pricing](https://mlopsde.me/pricing).*

---

## Self-Hosting & Fleet Migration

```bash
# Docker Compose control plane
docker compose up -d

# Kubernetes Helm chart (beta; create Secret referenced by existingSecret first)
helm install mlops deploy/helm/mlops-control-plane -n mlops --create-namespace

# Preview migrating an existing Balena or Mender fleet (defaults to --dry-run)
python scripts/migrate_from_balena_or_mender.py --source balena --input export.csv
```

---

## Repository Layout

```text
├── edge-agent/       # Static Go 1.26 daemon (OTA, crypto, drift, Prometheus, Xid, systemd)
├── sdk/
│   ├── mlops_dev/    # Python SDK & CLI package (PyPI: mlops-dev)
│   ├── server/       # Flask control-plane API (8/8 parity with frontend/api/)
│   └── tests/        # 84 SDK/server tests (+ 33 in frontend/api/tests/)
├── frontend/         # Web app, docs, legal/security pages, OpenAPI 3.1, Vercel API mirror
├── deploy/helm/      # Kubernetes Helm chart for air-gapped / VPC self-hosting
├── scripts/          # Migration CLI, HIL compiler worker, physical board proof harness
├── docs/             # Architecture figures & BCDR / governance documentation
├── tests/            # Playwright E2E smoke tests
└── .github/          # PR gate, native ARM64 + QEMU CI, security/license scans, SLSA releases
```

---

## Local Development

```bash
git clone https://github.com/Raghunath2604/Raghunath2604-mlops-dev.git
cd Raghunath2604-mlops-dev

# Python backend & SDK (all 117 tests)
pip install -r requirements.txt
TESTING=true pytest -q

# Go Edge Agent
cd edge-agent
go vet ./...
go test -race ./...

# Frontend build & sitemap
cd ../frontend
npm ci
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the `main → staging → feature/*` branch workflow, `8/8` parity invariant, and DCO 1.1 (`git commit -s`) sign-off requirement.

---

## Security, Governance & Legal

- **Security Architecture & Disclosure:** [mlopsde.me/security](https://mlopsde.me/security) · [SECURITY.md](SECURITY.md) · [`security.txt`](https://mlopsde.me/.well-known/security.txt) (`security@mlopsde.me`)
- **Compliance & Policies:** [DPA](https://mlopsde.me/dpa) · [Privacy](https://mlopsde.me/privacy) · [Terms](https://mlopsde.me/terms) · [Refunds](https://mlopsde.me/refunds) · [BCDR, AUP & SOC 2 Roadmap](docs/GOVERNANCE_BCDR_AND_COMPLIANCE.md)
- **Engineering Docs:** [Edge Agent](edge-agent/README.md) · [Python SDK](sdk/README.md) · [OpenAPI 3.1](frontend/openapi.json) · [Changelog](CHANGELOG.md) · [Deployment Guide](DEPLOY.md)

## License

Apache License 2.0 — see [LICENSE](LICENSE).
