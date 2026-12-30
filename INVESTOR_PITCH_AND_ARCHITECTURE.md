# mlopsde.me — Investor Pitch & Technical Architecture Guide

**Founder:** Raghunathareddy GR (launching initially as Individual / Unregistered Business in India)  
**Live Platform:** https://mlopsde.me · **Release:** `v0.8.1`  
**Pitch Deck (Canva):** https://www.canva.com/d/b7qYYzoJZzfkmkt  
**Category:** Edge AI Infrastructure / Offline-First MLOps Control Plane

---

## 1. Executive Summary

> **"Compile once. Never brick the edge. Ed25519-signed `BSDIFF40` deltas, driver ABI gating, and atomic A/B rollback."**

Cloud model serving is solved. Deploying, verifying, monitoring, and safely rolling back models across heterogeneous **physical edge AI hardware** (NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, Apple CoreML, and GGUF + LoRA runtimes) over cellular or intermittent links is still fragile.

### Three Core Problems
1. **Fragile OTA updates:** Multi-gigabyte container pulls fail over cellular links and brick remote hardware.
2. **Silent drift:** Glare, dust, and sensor shifts degrade field accuracy unnoticed.
3. **Expensive field recovery:** Dispatching technicians to re-flash remote units is slow and costly.

### The `mlopsde.me` Solution (`v0.8.1`)
- **Multi-Silicon Compiler Profiles & Worker:** Target profiles for NVIDIA TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO IR, Apple CoreML, and GGUF + LoRA (`/v1/compiler/compile` currently returns `target_manifest_profile`; `scripts/compiler_worker.py` runs real ONNX INT8 quantization locally and wraps vendor toolchains mounted at `/opt/toolchain`).
- **Ed25519-Signed `BSDIFF40` Delta OTA:** Host-verified `99.77%` delta reduction on uncompressed ONNX/PyTorch weights (`105,140 B → 241 B`; `7.32%` on zip-compressed `.pt`), automatic delta-to-full fallback, SHA-256 verification, and atomic A/B symlink swaps (`slots/{A,B}`).
- **Local Watchdog, ABI Gate & SQL Copilot:** Server-side BSP/driver ABI compatibility gate (`/v1/deployments/preflight`), `<300ms` local rollback target (field-board CSVs pending), plus read-only tenant-scoped SQL Copilot (`SELECT`-only, `LIMIT 100`, `2000ms` statement timeout).
- **Static CGO-Free Go Agent:** Go 1.26 binaries (`4.5 MB` ARM64 `.tar.gz`, 19 immutable release assets on `v0.8.1`) with CycloneDX 1.5 SBOM and `SHA256SUMS.txt`.

---

## 2. System Architecture

```mermaid
graph TD
    subgraph Edge["Edge Hardware Fleet (Go 1.26 Agent v0.8.1)"]
        HW1["NVIDIA Jetson Orin / Nano"]
        HW2["Hailo-8 / Rockchip RK3588"]
        HW3["OpenVINO / CoreML / RPi 5"]
        AGENT["mlops-agent\nEd25519 + SHA-256 + A/B Slots\nSQLite WAL Ring Buffer"]
        HW1 --- AGENT
        HW2 --- AGENT
        HW3 --- AGENT
    end

    subgraph Plane["Control Plane (https://mlopsde.me)"]
        CF["Cloudflare Full (strict)\nTLS 1.2/1.3 + Brotli + HTTP/3 + Turnstile"]
        API["Flask + Gunicorn/Gevent API\n(8/8 parity: sdk/server ↔ frontend/api)"]
        DB[("Neon PostgreSQL\n~1.1–2.5ms warm")]
        SENTRY["Sentry Errors + 60s /readyz Monitor"]
        CF --> API
        API --- DB
        API --- SENTRY
    end

    AGENT -->|"Heartbeats, Telemetry & Delta Pull"| CF
```

---

## 3. Pricing Ladder & Computed Unit Economics

Live `PLAN_CATALOG` (USD & INR):

| Plan | USD / mo | INR / mo | Devices | Compile Min | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Free** | `$0` | `₹0` | `10` | `30` | `2 GB` |
| **Starter Pro** | `$49` | `₹3,999` | `25` | `200` | `25 GB` |
| **Growth** | `$99` | `₹7,999` | `50` | `600` | `100 GB` |
| **Fleet / Team** | `$499` | `₹41,999` | `500` | `3,000` | `500 GB` |

Growth (`$99/mo`) baseline from [founder/numbers.json](founder/numbers.json) (compiled in [founder/business-plan.md](founder/business-plan.md), **`Verdict: Profitable`**):
- **Contribution margin:** **`$84.83`** per `$99.00` subscription-month (**`86%`**).
- **Fixed costs (estimate):** `$101/mo` · **Break-even:** `1` subscription-month/day.
- **Year 1 operating profit (at plan `2/day`):** **`$31,872`** on **`$38,610`** revenue (`84%` margin).
- **Estimated startup spend:** `$750` (payback **Month 3**).

*(Note: Earlier simulated board/panel artifacts in `founder/board.md` and `founder/panel/results.json` evaluated the prior `$149/mo` draft pitch — projections only, pending live pilot validation.)*

---

## 4. Verified Production & Engineering Evidence

- **Production:** Live at `https://mlopsde.me` (Vercel + Neon PostgreSQL `~2.3ms` `/readyz`), Cloudflare `Full (strict)` TLS 1.2/1.3, `_dmarc`, Email 2FA, Brotli, HTTP/3, Turnstile, `MLOPS_DISABLE_DEMO_SANDBOX=true`, Sentry + 60s external uptime monitor, live SMTP email.
- **Release `v0.8.1`:** Published on [GitHub Releases](https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.1) with 19 immutable assets (cross-compiled Go 1.26 archives, SDK, source, `.sha256` digests, `sbom.cdx.json`, and `SHA256SUMS.txt`).
- **Quality & Verification:** `8/8` server SHA-256 parity, `76/76` backend pytest passing, `9/9` live Playwright E2E smoke tests, `8/8` CI workflows green including real `linux/arm64` QEMU OTA + rollback execution. *(Honest pre-revenue baseline: live Stripe/Razorpay secret keys, Cloudflare R2, Linux GPU `/opt/toolchain` runner, and physical field-board CSVs are pending.)*

---

## 5. Immediate Execution Roadmap
1. Activate live billing keys directly in Vercel Production (Stripe + Razorpay Individual KYC).
2. Verify Cloudflare Email Routing (`security@`, `dmarc@`, `hello@mlopsde.me`) and resolve stale `api.mlopsde.me` Render CNAME.
3. Run the 14-day **5-device hardware pilot** ([founder/pilot-playbook.md](founder/pilot-playbook.md)) to convert first paying design partners.
