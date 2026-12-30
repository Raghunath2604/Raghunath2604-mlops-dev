# mlopsde.me — One-Page Overview

**Founder:** Raghunathareddy GR (launching initially as Individual / Unregistered Business in India)
**Live Platform:** https://mlopsde.me · **Release:** `v0.8.1` (19 immutable GitHub Release assets + CycloneDX 1.5 SBOM + SHA-256 digests)

---

### Problem
1. **Fragile OTA updates:** multi-gigabyte container pulls fail over cellular links and brick remote hardware.
2. **Silent drift:** glare, dust, and sensor shifts degrade field accuracy unnoticed.
3. **Expensive field recovery:** dispatching technicians to re-flash remote devices is slow and costly.

### Solution (`mlopsde.me`)
- **Multi-Silicon Auto-Compiler:** NVIDIA TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO IR, Apple CoreML, and GGUF + LoRA.
- **Ed25519-Signed `BSDIFF40` Delta OTA:** Host-verified `99.77%` delta reduction on uncompressed ONNX/PyTorch weights (`105,140 B → 241 B`; `7.32%` on zip `.pt`), automatic delta-to-full fallback, SHA-256 verification, and atomic A/B symlink swaps.
- **Local Watchdog, ABI Gate & SQL Copilot:** BSP/driver ABI compatibility preflight (`/v1/deployments/preflight`), `<300ms` rollback target (field-board CSVs pending), plus read-only tenant-scoped SQL Copilot (`LIMIT 100`, `2000ms` timeout).

### Pricing & Unit Economics (Growth Tier `$99/mo` Baseline, Computed)
| Metric | Value |
| --- | ---: |
| Live Ladder | Free `$0` (10 devs) · Starter Pro `$49`/`₹3,999` (25) · Growth `$99`/`₹7,999` (50) · Fleet/Team `$499`/`₹41,999` (500) |
| Contribution Margin | **$84.83** per `$99.00` Growth subscription-month (**86%**) |
| Fixed Costs (estimate) | `$101/mo` · Break-even: **1 subscription-month/day** |
| Year 1 Operating Profit | **$31,872** on **$38,610** revenue (profit margin at plan `2/day`: **84%**) |
| Startup Spend (estimate) | **`$750`** (cash needed before payback: **`$750`**, earned back **month 3**) |

### Verified Evidence (2026-12-30)
- Production live on Vercel + Neon PostgreSQL (`~2.3ms` `/readyz`), Cloudflare `Full (strict)` + `_dmarc` + Email 2FA + Brotli + HTTP/3 + Turnstile, `MLOPS_DISABLE_DEMO_SANDBOX=true`, Sentry error tracking + 60s uptime monitor, live SMTP email, `8/8` parity.
- **Verification Suite:** `76/76` backend tests + `9/9` live Playwright smoke checks + `8/8` CI workflows green including real `linux/arm64` QEMU E2E (`mlops-agent-linux-arm64` probe, OTA & `v1.0 → v2.0 → v1.0` rollback), and real physical-host E2E (`scripts/real_host_e2e.py`: ONNX `105,140 B → 241 B` / `99.77%` delta after fixing `BSDIFF40` seek bug).
- **Honest Gaps:** Pre-revenue (`$0` MRR, `0` paying customers, `0` physical field-board deployments yet); live Stripe/Razorpay secret keys, Cloudflare R2 (`S3_*`), and a Linux GPU runner with `/opt/toolchain` remain pending. Earlier simulated board/panel (`founder/board.md`, `founder/panel/results.json`) evaluated the prior `$149/mo` draft pitch — projections only.

### Immediate Focus
Finish external billing activation (Stripe/Razorpay keys in Vercel + Razorpay Individual KYC), verify Cloudflare Email Routing (`security@`/`dmarc@`/`hello@mlopsde.me`), clean up stale `api.mlopsde.me` Render CNAME, and execute a 5-device hardware pilot.
