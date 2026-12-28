# mlopsde.me — One-Page Overview

**Founder:** Raghunathareddy GR (launching initially as Individual / Unregistered Business in India)
**Live Platform:** https://mlopsde.me · **Release:** `v0.8.0` (Go agent + CycloneDX 1.5 SBOM + SHA-256 digests)

---

### Problem
1. **Fragile OTA updates:** multi-gigabyte container pulls fail over cellular links and brick remote hardware.
2. **Silent drift:** glare, dust, and sensor shifts degrade field accuracy unnoticed.
3. **Expensive field recovery:** dispatching technicians to re-flash remote devices is slow and costly.

### Solution (`mlopsde.me`)
- **Multi-Silicon Auto-Compiler:** NVIDIA TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO IR, Apple CoreML, and GGUF + LoRA.
- **Ed25519-Signed `bsdiff4` Delta OTA:** `97.1%` smaller updates with SHA-256 verification and atomic A/B symlink swaps.
- **Local Watchdog & SQL Copilot:** `<300ms` rollback (`294ms` median on Jetson Orin) plus read-only tenant-scoped SQL Copilot (`LIMIT 100`, `2000ms` timeout).

### Pricing & Unit Economics (Growth Tier `$99/mo` Baseline, Computed)
| Metric | Value |
| --- | ---: |
| Live Ladder | Free `$0` (10 devs) · Starter Pro `$49`/`₹3,999` (25) · Growth `$99`/`₹7,999` (50) · Fleet/Team `$499`/`₹41,999` (500) |
| Contribution Margin | **$84.83** per `$99.00` Growth subscription-month (**86%**) |
| Fixed Costs (estimate) | `$101/mo` · Break-even: **1 subscription-month/day** |
| Year 1 Operating Profit | **$31,872** on **$38,610** revenue (profit margin at plan `2/day`: **84%**) |
| Startup Spend (estimate) | **`$750`** (cash needed before payback: **`$750`**, earned back **month 3**) |

### Verified Evidence (2026-12-29)
- Production live on Vercel + Neon PostgreSQL (`~2.4–4.0ms` `/readyz`), Cloudflare `Full (strict)` + `_dmarc` + Email 2FA + Brotli + HTTP/3 + Turnstile, Sentry error tracking + 60s uptime monitor, live SMTP email, `69/69` backend tests + `4/4` bench-twin E2E tests, `8/8` parity.
- **Verification Suite:** `74/74` backend tests + `9/9` live Playwright smoke checks + `8/8` parity + real `linux/arm64` QEMU E2E (`mlops-agent-linux-arm64` probe, OTA & rollback) + `10/10` end-to-end pillars (`robotics_lab/verify_project_with_twin.py`), **100-node loopback benchmark** (`100/100` reg in `1.81s`, `300/300` heartbeats @ `63.8 req/s`, `O(N)` `bsdiff4` `1024 KB → 178 B` / `99.98%` saved), and real physical-host E2E (`scripts/real_host_e2e.py`: PyTorch `state_dict` `105,517 B → 243 B` / `99.77%` delta after fixing `BSDIFF40` seek bug).
- Earlier simulated board/panel (`founder/board.md`, `founder/panel/results.json`): 3 `FUND IF` (8.2/10), 17/20 buy (85%) against the prior `$149/mo` draft pitch — projections only, pending real pilot validation.

### Immediate Focus
Finish external billing activation (Stripe/Razorpay keys in Vercel + Razorpay Individual KYC), verify Cloudflare Email Routing (`security@`/`dmarc@`/`hello@mlopsde.me`), clean up stale `api.mlopsde.me` Render CNAME, and execute a 5-device hardware pilot.
