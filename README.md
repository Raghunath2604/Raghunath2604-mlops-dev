<div align="center">
  <img src="frontend/icon-192.png" width="76" height="76" alt="mlopsde.me logo" />

  <h1>mlopsde.me</h1>

  <p>
    <strong>Offline-first release control plane for physical AI fleets.</strong><br />
    Ship signed <code>BSDIFF40</code> model deltas, block bad driver ABIs before download,<br />
    and roll back locally on Jetson, Raspberry Pi 5, RK3588, and x86 IPCs — without Kubernetes.
  </p>

  <p>
    <a href="https://mlopsde.me">Website</a> &nbsp;·&nbsp;
    <a href="https://mlopsde.me/docs">Docs</a> &nbsp;·&nbsp;
    <a href="https://mlopsde.me/vs-balena">Compare</a> &nbsp;·&nbsp;
    <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.1">Release v0.8.1</a> &nbsp;·&nbsp;
    <a href="https://pypi.org/project/mlops-dev/">PyPI</a> &nbsp;·&nbsp;
    <a href="https://discord.gg/Tb47N9NaPk">Discord</a>
  </p>

  <p>
    <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Raghunath2604/Raghunath2604-mlops-dev/test.yml?branch=staging&label=CI&style=flat-square" alt="CI Status" /></a>
    <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.1"><img src="https://img.shields.io/badge/release-v0.8.1-0F1015?style=flat-square" alt="Release v0.8.1" /></a>
    <a href="https://pypi.org/project/mlops-dev/"><img src="https://img.shields.io/pypi/v/mlops-dev?style=flat-square&color=FD562A" alt="PyPI Version" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-2563EB?style=flat-square" alt="Apache 2.0 License" /></a>
  </p>
</div>

<p align="center">
  <a href="https://mlopsde.me">
    <img src="frontend/hero-obsidian-v6.webp" alt="mlopsde.me edge AI hardware control plane" width="100%" />
  </a>
</p>

> **Software-only platform** — bring your own edge hardware. Active domain: `mlopsde.me` (planned 2028 move to `mlopsdev.com`).

---

## 60-Second Quickstart

**1. Install the static Go edge agent** (`~4.5 MB` ARM64 `.tar.gz`, verified against [`SHA256SUMS.txt`](https://mlopsde.me/dl/SHA256SUMS.txt)):

```bash
curl -fsSL https://mlopsde.me/install.sh | sh
```

**2. Install the Python SDK & deploy a model:**

```bash
pip install mlops-dev
export MLOPS_API_KEY="mlops_live_..."

mlops status
mlops deploy defect-detector:v1.0 --target jetson-prod-01
mlops rollback --to defect-detector:v0.9
```

```python
import mlops_dev as mlops

client = mlops.Client()
client.models.push("./model.onnx", name="defect-detector", tag="v1.0")
client.deployments.create(model_name="defect-detector", tag="v1.0", target="jetson-prod-01")
```

---

## Why mlopsde.me?

OS-level OTA tools manage full Linux images; cloud MLOps tools assume fast, always-on internet. **mlopsde.me** owns the ML model and inference runtime layer between them.

| Capability | **mlopsde.me** | Balena | Mender | AWS Greengrass | Bash / Ansible |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Static binary footprint** | `~4.5 MB` Go `.tar.gz` | OS + Docker | Go + OS image | JVM / Python | Scripts |
| **Pre-download driver ABI gate** | L4T / CUDA / HailoRT / RKNN | No | Custom script | No | No |
| **Binary delta updates** | `BSDIFF40` + `zstd` | Docker layers | OS delta add-on | Full artifact | `rsync` |
| **Atomic model `slots/{A,B}` rollback** | Built in (offline) | Container restart | Artifact module | Component ver. | Manual |
| **On-device KL drift & Xid diagnostics** | Built in | BYO | BYO | SageMaker | None |
| **OS / bootloader A/B rootfs** | Pair w/ L4T / Mender | Yes | Yes | No | No |

Full side-by-side breakdown: **[mlopsde.me/vs-balena](https://mlopsde.me/vs-balena)**

---

## Supported Hardware

| Platform | Class Tag | Runtime / Accelerator | Support |
| :--- | :--- | :--- | :--- |
| **NVIDIA Jetson Orin / NX / Nano** | `jetson_orin` / `jetson_nano` | TensorRT 10 · CUDA 12 | Primary |
| **Raspberry Pi 5 + Hailo-8 / 8L** | `rpi5` / `hailo8` | HailoRT HEF · ONNX Runtime | Primary |
| **Rockchip RK3588 NPU** | `rk3588` | RKNN-Toolkit2 INT8 | Primary |
| **Intel Core / Xeon / Arc** | `x86_64` / `openvino` | OpenVINO IR | Primary |
| **Apple Silicon** | `darwin_arm64` / `coreml` | CoreML 8 `.mlpackage` | Primary |
| **Quantized Edge SLMs / VLMs** | `gguf` / `lora` | `llama.cpp` · MLC · TRT-LLM | Primary |
| **Google Coral Dev Board** | `coral` | Edge TPU delegate | Experimental |
| **Generic ARM / RISC-V Linux** | `arm_custom` / `riscv64_cpu` | ONNX Runtime (kernel 4.9+) | Best-effort |

---

## Architecture

<p align="center">
  <a href="https://mlopsde.me/workflow">
    <img src="docs/assets/architecture-dynamic.svg" alt="mlopsde.me system architecture" width="100%" />
  </a>
</p>

- **Edge Daemon (`edge-agent/`):** Static Go 1.26 binary with atomic `slots/{A,B}` swaps, `BSDIFF40` + HTTP `Range` resume, `2.5×` disk/inode preflight, maintenance windows, post-swap health hooks, air-gap `--apply-bundle` updates, LAN pull-through caching (`MLOPS_LAN_CACHE_URL`), and a `500 MB` SQLite WAL offline ring buffer.
- **Zero-Trust Security:** Ed25519 manifest signing, `TrustedKeyring` key rotation & revocation, optional `MLOPSENC1` AES-256-GCM weight encryption, monotonic anti-rollback counters, TPM 2.0 / ATECC608 probe, hardened `systemd` unit, outbound TCP `443` only, CycloneDX 1.5 SBOM + `osv-scanner` + Sigstore SLSA provenance.
- **Observability:** Fixed-point KL drift watchdog, `p50`/`p95`/`p99` latency & FPS, loopback Prometheus `GET /metrics`, NVIDIA Xid fault parser (`GET /diagnostics`), shadow-mode A/B diffing, and Slack/PagerDuty webhooks.
- **Control Plane (`sdk/server/` ↔ `frontend/api/`):** Multi-tenant Flask + Neon PostgreSQL API (`8/8` byte-identical parity enforced in CI), Argon2id auth, RBAC, OAuth 2.0, read-only SQL Copilot (`LIMIT 100`, `2000ms`), and append-only SHA-256 hash-chained audit logs.

---

## Honest Scope & Verification Status

| Scope | Status | Notes |
| :--- | :--- | :--- |
| **Model & runtime layer (`slots/{A,B}`)** | Protected | Bad downloads, failed Ed25519/SHA-256 checks, ABI mismatches, OOM/thermal spikes, crashes, and failing health hooks roll back locally offline. |
| **OS kernel, rootfs & bootloader** | Out of scope | Pair with NVIDIA L4T A/B rootfs, Mender, or OSTree for OS partition recovery. See [mlopsde.me/security](https://mlopsde.me/security). |
| **Automated CI** | Passing | `117/117` pytest (`84` SDK + `33` API), `8/8` API parity, `go test -race`, UPX `<8 MB` builds, QEMU `arm64` OTA/rollback, native `ubuntu-24.04-arm` runner, `govulncheck`, `gitleaks`, `npm audit`, and `go-licenses` (0 GPL/AGPL). |
| **Physical silicon field CSVs** | Pending | Emulated & server ARM64 tests pass; real Jetson Orin / RPi 5 + Hailo-8 / RK3588 thermal, LTE-drop, and power-cut CSV logs remain pending via [`scripts/board_proof_check.sh`](scripts/board_proof_check.sh). |

---

## Pricing

Explicit hard caps with zero surprise overages — downgrade cleanly anytime while deployed nodes keep serving offline. Annual prepay saves 2 months.

| Plan | USD / mo | INR / mo | Devices | Compile Min | Storage |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Starter** | `$0` | `₹0` | `10` | `30` | `2 GB` |
| **Starter Pro** | `$49` | `₹3,999` | `25` | `200` | `25 GB` |
| **Growth** | `$99` | `₹7,999` | `50` | `600` | `100 GB` |
| **Fleet** | `$499` | `₹41,999` | `500` | `3,000` | `500 GB` |

*Storage overage: `$0.08 / GB`. Live Stripe & Razorpay billing activates at commercial launch — see [mlopsde.me/pricing](https://mlopsde.me/pricing).*

---

<details>
<summary><strong>Self-Hosting &amp; Fleet Migration</strong></summary>

```bash
# Docker Compose control plane
docker compose up -d

# Kubernetes Helm chart (beta; create Secret referenced by existingSecret first)
helm install mlops deploy/helm/mlops-control-plane -n mlops --create-namespace

# Preview migrating a Balena or Mender fleet (defaults to --dry-run)
python scripts/migrate_from_balena_or_mender.py --source balena --input export.csv
```

See [DEPLOY.md](DEPLOY.md) and [`deploy/helm/mlops-control-plane/`](deploy/helm/mlops-control-plane/Chart.yaml).

</details>

<details>
<summary><strong>Repository Layout</strong></summary>

```text
├── edge-agent/       # Static Go 1.26 daemon (OTA, crypto, drift, Prometheus, Xid, systemd)
├── sdk/
│   ├── mlops_dev/    # Python SDK & CLI package (PyPI: mlops-dev)
│   ├── server/       # Flask control-plane API (8/8 parity with frontend/api/)
│   └── tests/        # 84 SDK/server tests (+ 33 in frontend/api/tests/)
├── frontend/         # Web app, docs, legal/security pages, OpenAPI 3.1, Vercel API mirror
├── deploy/helm/      # Kubernetes Helm chart for air-gapped / VPC self-hosting
├── scripts/          # Migration CLI, HIL ORT worker, physical board proof harness
├── docs/             # Architecture SVG & BCDR / governance documentation
├── tests/            # Playwright E2E smoke tests
└── .github/          # PR gate, native ARM64 + QEMU CI, security/license scans, SLSA releases
```

</details>

<details>
<summary><strong>Local Development</strong></summary>

```bash
git clone https://github.com/Raghunath2604/Raghunath2604-mlops-dev.git
cd Raghunath2604-mlops-dev

# Python backend & SDK (117 tests)
pip install -r requirements.txt
TESTING=true pytest -q

# Go edge agent
cd edge-agent && go vet ./... && go test -race ./...

# Frontend build & sitemap
cd ../frontend && npm ci && npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the `main → staging → feature/*` workflow, `8/8` parity invariant, and DCO 1.1 (`git commit -s`) sign-off requirement.

</details>

---

## Documentation, Security & Legal

- **Docs:** [Edge Agent](edge-agent/README.md) · [Python SDK](sdk/README.md) · [OpenAPI 3.1](frontend/openapi.json) · [Changelog](CHANGELOG.md) · [Deployment Guide](DEPLOY.md)
- **Security:** [mlopsde.me/security](https://mlopsde.me/security) · [SECURITY.md](SECURITY.md) · [`security.txt`](https://mlopsde.me/.well-known/security.txt) (`security@mlopsde.me`)
- **Governance & Legal:** [DPA](https://mlopsde.me/dpa) · [Privacy](https://mlopsde.me/privacy) · [Terms](https://mlopsde.me/terms) · [Refunds](https://mlopsde.me/refunds) · [BCDR, AUP & SOC 2 Roadmap](docs/GOVERNANCE_BCDR_AND_COMPLIANCE.md)

## License

Licensed under the [Apache License 2.0](LICENSE).
