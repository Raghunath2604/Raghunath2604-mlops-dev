# mlopsde.me — Competitive Landscape Analysis

## 1. Competitor Comparison

| Competitor | Type | Representative Pricing | Focus |
|---|---|---|---|
| **BalenaCloud** | Direct | `$0` (10 dev) / ~`$159` Prototype (30) / ~`$329` Pilot (60) / ~`$1,439` Prod (110) | Container orchestration for embedded Linux |
| **Mender (Northern.tech)** | Direct | `$0` OSS / ~`$34` Basic / ~`$291` Professional (required for delta updates) | Linux OS/app OTA updates |
| **AWS IoT Greengrass** | Direct | Per-device + IoT Core/S3/egress | AWS-coupled edge runtime & components |
| **Azure IoT Edge** | Direct | Free agent + IoT Hub tiers | Azure-coupled container execution |
| **Edge Impulse** | Direct | Developer / Enterprise tiers | Embedded ML training & firmware flashing |
| **Weights & Biases** | Indirect | Per-seat cloud MLOps tiers | Experiment tracking & cloud registry |
| **DIY SSH / Ansible** | Substitute | `$0` license (high ops/downtime cost) | Manual scripts, SCP/rsync, cron jobs |

*(Competitor prices and feature tiers change frequently — verify live pricing pages before citing external quotes publicly.)*

---

## 2. Where `mlopsde.me` Sits (Live `PLAN_CATALOG`)
- **Free:** `$0` (`10` devices)
- **Starter Pro:** `$49/mo` / `₹3,999/mo` (`25` devices)
- **Growth:** `$99/mo` / `₹7,999/mo` (`50` devices — `$1.98/device/mo`)
- **Fleet / Team:** `$499/mo` / `₹41,999/mo` (`500` devices — `$1.00/device/mo`)

---

## 3. Core Differentiation
Generic Linux fleet managers pull large container images and have no ML-aware drift or canary rollback layer; cloud ML trackers don't ship signed, atomic OTA updates to physical boards. `mlopsde.me` owns the narrow gap in between:
- **Multi-silicon compiler profiles & worker** (TensorRT, Hailo-8 HEF, RK3588, OpenVINO, CoreML, GGUF + LoRA; vendor binaries require Linux GPU runner with `/opt/toolchain`)
- **Ed25519-signed `BSDIFF40` delta OTA** (`99.77%` smaller on uncompressed host ONNX weights; `7.32%` on zip `.pt`) with SHA-256 verification and automatic full-artifact fallback
- **Offline-first `4.5 MB` static Linux Go agent (`v0.8.1`)** with BSP/driver ABI compatibility gate, atomic A/B slots, and `<300ms` local rollback target (field-board CSVs pending)
