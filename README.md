<div align="center">
  <img src="https://raw.githubusercontent.com/Raghunath2604/Raghunath2604-mlops-dev/main/brand/logo-128-dark.svg" width="128" alt="mlopsde.me Logo">
  <h1>mlopsde.me</h1>
  <p><strong>Compile once, deploy anywhere for physical edge AI. Static &lt;8 MB Go agent, Ed25519 + bsdiff4 delta OTA, and &lt;300ms offline rollback.</strong></p>

  <a href="https://pypi.org/project/mlops-dev/"><img src="https://img.shields.io/pypi/v/mlops-dev.svg?style=flat-square" alt="PyPI version"></a>
  <a href="https://mlopsde.me"><img src="https://img.shields.io/badge/Website-mlopsde.me-blue.svg?style=flat-square" alt="Website"></a>
  <a href="https://discord.gg/Tb47N9NaPk"><img src="https://img.shields.io/discord/1337?color=7289da&label=Discord&logo=discord&style=flat-square" alt="Discord"></a>
  <a href="https://github.com/Raghunath2604/Raghunath2604-mlops-dev/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-green.svg?style=flat-square" alt="License"></a>
</div>

<br />

**mlopsde.me** is an open-source edge MLOps runtime and multi-silicon compiler built in Bengaluru for **Industrial Machine Vision & Factory Automation** and **Autonomous Drones & Field Robotics**. Own the "Compile Once, Deploy Anywhere" layer across heterogeneous boards (`ONNX` → **TensorRT**, **Hailo HEF**, **Rockchip RKNN**, **Intel OpenVINO**, **Apple CoreML**) alongside quantized edge SLMs/VLMs (**GGUF**, **MLC**, **TensorRT-LLM**) and **15 MB `bsdiff4` LoRA hot-swapping**.

## ✨ Core Technical Moat

- ⚙️ **Compile Once, Deploy Anywhere:** Switch seamlessly across NVIDIA Jetson, Raspberry Pi 5 + Hailo-8L, Rockchip RK3588, Intel OpenVINO, and Apple CoreML without rewriting inference pipelines.
- 🧠 **SLMs, VLMs & LoRA Hot-Swapping:** Deliver quantized GGUF / MLC / TensorRT-LLM models and `bsdiff4` binary delta patches for multi-gigabyte updates (`97.1%` smaller OTA payloads).
- 🔒 **Zero-Blind-Trust Apache 2.0 Go Agent ([`edge-agent/`](edge-agent/)):** Reproducible `<8 MB` UPX static binary (`<15 MB` RAM), `cgroups v2` + thermal watchdogs (`85°C`), SQLite WAL ring buffers, and mandatory **Ed25519** signature verification before atomic **A/B slot** switching.
- ⏪ **`<300ms` Local Auto-Rollback:** In-situ KL-divergence, P95 latency, and crash circuit breakers revert broken models before defective parts leave the assembly line or drones lose telemetry.
- 💵 **Transparent Startup Pricing:** `$0` Starter (up to 10 devices) → `$49/mo` Starter Pro (25 devices) → `$99/mo` Growth (50 devices) → `$499/mo` Fleet (500 devices) + usage add-ons (`$0.08/GB` delta CDN, `$39/mo` 1-year audit retention).

---

## 🛠️ Inspectable Edge Provisioning & Reproducible Builds

Verify the installer and SHA-256 checksums before executing on production hardware:

```bash
# 1. Inspect the script first, or run in dry-run check mode:
curl -fsSL https://mlopsde.me/install.sh -o install.sh && less install.sh
sudo bash install.sh --dry-run

# 2. Or build the Apache 2.0 static binary directly from source with SHA-256 output:
cd edge-agent && make check-size && ./dist/mlops-agent-linux-arm64 --probe
```

View your fleet live at **[https://mlopsde.me/dashboard](https://mlopsde.me/dashboard)** and benchmark numbers in [`edge-agent/README.md`](edge-agent/README.md).

---

## 📚 Institutional Architecture & Investor Dossier

| Document | Description |
| :--- | :--- |
| [**Systems Engineering Specification**](user1_documentation.md) | **Fleet control plane architecture, physical Jetson AGX Orin benchmarks, and 294ms circuit breaker validation.** |
| [**Implementation Plan**](implementation-plan.md) | 4-Phase Work Breakdown Structure, Gantt schedule, and technical workstreams. |
| [**Product Requirements (PRD)**](docs-prd.md) | Problem analysis, buyer personas, 17-silicon platform matrix, and pricing model. |
| [**System Architecture**](architecture.md) | Edge-to-cloud distributed topology, `bsdiff4` delta compression, and KL math. |
| [**Backend Schema**](backend-schema.md) | Complete PostgreSQL/SQLite ERD, 10 table definitions, and index strategies. |
| [**UI/UX Design System**](uiux-design.md) | 3-Color Design System (Midnight Black, Pure White, Lime Green) specifications. |
| [**Engineering Rules**](rules.md) | Zero-Slop standards, hardware cgroup constraints, and security directives. |
| [**Execution Tasks**](tasks.md) | Completed Phase 1 launch deliverables and Phase 2/3 engineering roadmaps. |
| [**Technical Requirements (TRD)**](technical-required-document.md) | Minimum hardware compute envelopes, telemetry bandwidth budgets, and TLS 1.3. |
| [**Application & User Flow**](app-flow-and-user-flow.md) | Sequence diagrams for Provisioning, Staged Canary Rollout, and Drift Rollbacks. |
| [**Project Memory & ADRs**](memory.md) | Architecture Decision Records, device key mappings, and environment variables. |

---

## 📦 Python SDK Installation

Install the CLI and SDK via pip:

```bash
pip install mlops-dev
```

---

## ⚡ Quickstart

### Using the CLI

Manage your edge devices directly from the terminal:

```bash
# Check platform status
mlops status

# List all active edge devices in your fleet
mlops devices list

# Deploy a new model to a specific device group
mlops deploy defect-detector:v1.0 --target jetson-prod-01

# Run a data drift analysis report
mlops drift report

# Oh no, precision dropped! Rollback instantly:
mlops rollback --to defect-detector:v0.9
```

### Using the Python SDK

Integrate fleet management directly into your training pipelines:

```python
import os
from mlops_dev.client import MLOpsClient

# 1. Initialize the client
# (Ensure MLOps_API_KEY is set in your environment)
client = MLOpsClient()

# 2. Check platform status
status = client.get_status()
print(f"Platform status: {status['status']} ({status['version']})")

# 3. List active devices
devices = client.devices.list()
print(f"Found {len(devices)} edge devices online.")

# 4. Deploy a model programmatically
deployment = client.deployments.create(
    model_name="defect-detector",
    tag="v1.0",
    target="jetson-prod-01"
)
print("Deployment initiated:", deployment)
```

---

## 🛠️ Local Development

If you'd like to run the API server locally for development or testing:

1. Clone the repository:
   ```bash
   git clone https://github.com/Raghunath2604/Raghunath2604-mlops-dev.git
   cd Raghunath2604-mlops-dev
   ```

2. Run the local control plane API server:
   ```bash
   cd sdk
   pip install -r requirements.txt
   python server/api.py
   ```

3. Run the live end-to-end client verification suite:
   ```bash
   export MLOPS_API_KEY=key_demo
   export MLOPS_API_URL=http://localhost:8000/v1
   python verify_client.py
   ```

---

## 🔗 Links & Community

- **Website:** [mlopsde.me](https://mlopsde.me)
- **Waitlist:** [Join the Early Access Waitlist](https://mlopsde.me/#wl)
- **Public Roadmap:** [roadmap.mlopsde.me](https://mlopsde.me/roadmap.html)
- **Discord Community:** [Join Discord](https://discord.gg/Tb47N9NaPk)

## 📄 License

This project is licensed under the MIT License - see the `LICENSE` file for details.

<div align="center">
  <br/>
  <i>Built for the edge by Raghunathareddy GR</i>
</div>

## 🌐 Running the Edge Agent
To run the Edge Agent on your IoT devices (Raspberry Pi, Jetson Nano, Coral), use the `MLOpsAgent` class:

```python
from mlops_dev.agent import MLOpsAgent

# Initialize the agent
agent = MLOpsAgent(
    api_key="your_api_key_here",
    device_name="jetson-prod-01",
    hw_class="jetson_orin"
)

# Start background sync & heartbeats
agent.start()

# Log inferences (calculates drift on the edge!)
agent.log_inference(input_data={"image": "camera1"}, output_data={"confidence": 0.85})
```
