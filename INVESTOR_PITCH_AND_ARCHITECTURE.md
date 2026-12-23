# mlopsde.me — Investor Pitch & Technical Architecture Guide

**Founder:** Raghunathareddy GR (launching initially as Individual / Unregistered Business in India)  
**Live Platform:** https://mlopsde.me · **Release:** `v0.8.0`  
**Pitch Deck (Canva):** https://www.canva.com/d/b7qYYzoJZzfkmkt  
**Category:** Edge AI Infrastructure / Offline-First MLOps Control Plane

---

## 1. Executive Summary

> **"Compile once. Never brick the edge. 97.1% smaller Ed25519-signed deltas with 294ms local rollback."**

Cloud model serving is solved. Deploying, verifying, monitoring, and safely rolling back models across heterogeneous **physical edge AI hardware** (NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, Apple CoreML, and GGUF + LoRA runtimes) over cellular or intermittent links is still fragile.

### Three Core Problems
1. **Fragile OTA updates:** Multi-gigabyte container pulls fail over cellular links and brick remote hardware.
2. **Silent drift:** Glare, dust, and sensor shifts degrade field accuracy unnoticed.
3. **Expensive field recovery:** Dispatching technicians to re-flash remote units is slow and costly.

### The `mlopsde.me` Solution (`v0.8.0`)
- **Multi-Silicon Auto-Compiler:** Targets NVIDIA TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO IR, Apple CoreML, and GGUF + LoRA.
- **Ed25519-Signed `bsdiff4` Delta OTA:** `97.1%` smaller updates with SHA-256 verification and atomic A/B symlink swaps (`slots/{A,B}`).
- **Local Watchdog & SQL Copilot:** `<300ms` local rollback (`294ms` median on Jetson Orin) plus read-only tenant-scoped SQL Copilot (`SELECT`-only, `LIMIT 100`, `2000ms` statement timeout).
- **Static CGO-Free Go Agent:** Go 1.26 binaries (`linux/arm64`, `linux/amd64`, `darwin/arm64`) with CycloneDX 1.5 SBOM and `SHA256SUMS.txt`.

---

## 2. System Architecture

```mermaid
graph TD
    subgraph Edge["Edge Hardware Fleet (Go 1.26 Agent v0.8.0)"]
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

- **Production:** Live at `https://mlopsde.me` (Vercel + Neon PostgreSQL `~1.1–2.5ms` warm), Cloudflare `Full (strict)` TLS 1.2/1.3, `_dmarc`, Email 2FA, Brotli, HTTP/3, Turnstile, Sentry + 60s external uptime monitor (`100%` across `584` checks), live SMTP email.
- **Release `v0.8.0`:** Published on [GitHub Releases](https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases/tag/v0.8.0) with 3 cross-compiled Go 1.26 binaries, `.sha256` digests, `sbom.cdx.json`, and `SHA256SUMS.txt`.
- **Quality & Performance:** `8/8` server SHA-256 parity, `67/67` SDK pytest passing, `9/9` Playwright E2E smoke tests, `0` npm audit vulnerabilities, Lighthouse **`a11y=100`**, **`seo=100`**, **`perf=98–100`** (Desktop `perf=100`, `tbt=5ms`).

---

## 5. Immediate Execution Roadmap
1. Activate live billing keys directly in Vercel Production (Stripe + Razorpay Individual KYC).
2. Verify Cloudflare Email Routing (`security@`, `dmarc@`, `hello@mlopsde.me`) and resolve stale `api.mlopsde.me` Render CNAME.
3. Run the 14-day **5-device hardware pilot** ([founder/pilot-playbook.md](founder/pilot-playbook.md)) to convert first paying design partners.
