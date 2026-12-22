# mlopsde.me · Business plan

**Verdict: Profitable**

- ✓ Each subscription_month earns $84.83 before fixed costs (86% contribution).
- ✓ Year 1 operating profit: $31,872.
- ✓ Break-even is 1 subscription_months a day against a capacity of 50.
- ✓ 17 of 20 simulated buyers buy (85%, the bar is 25%).

| key number | |
| --- | ---: |
| Price | $99.00 a subscription_month |
| Profit margin at plan | 84% per subscription_month |
| Break-even | 1 subscription_months a day |
| Year 1 operating profit | $31,872 |
| Startup spend | $750 |
| Cash needed before it pays for itself | $750 |
| Startup money earned back | month 3 |
| Buyer panel | 17 buy · 3 pass |

## The idea

- **What it is:** Offline-first Edge AI control plane, static Go agent (`v0.8.0`), multi-silicon compiler, Ed25519-signed `bsdiff4` delta OTA (`97.1%` smaller updates), and local `<300ms` rollback runtime (`294ms` measured median on Jetson Orin) for NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, CoreML, and quantized GGUF + LoRA runtimes.
- **Who it is for:** AI/ML Engineering Leads, Computer Vision Founders, Robotics Architects, and Industrial IoT teams deploying models onto physical hardware outside the data center.
- **What it sells, at what price:**
  - **Free:** `$0/month` (up to `10` devices, `2 GB` storage, `30` compile mins/mo).
  - **Starter Pro:** `$49/month` / `₹3,999/month` (up to `25` devices, `25 GB` storage, `200` compile mins/mo).
  - **Growth:** `$99/month` / `₹7,999/month` (up to `50` devices, `100 GB` storage, `600` compile mins/mo).
  - **Fleet / Team:** `$499/month` / `₹41,999/month` (up to `500` devices, `500 GB` storage, `3,000` compile mins/mo).
  - **Usage Add-On:** `$0.08/GB` hard-example ring-buffer storage overage.
- **Where and how:** Live control plane at `https://mlopsde.me`, one-line installer (`curl -fsSL https://mlopsde.me/install.sh | sh` and `install.ps1`), reproducible Go agent release (`v0.8.0` on GitHub Releases with CycloneDX 1.5 SBOM + SHA-256 checksums), Python SDK (`pip install mlops-dev`), and REST API.
- **Budget and constraints:** Bootstrapped by Founder Raghunathareddy GR (launching initially as Individual / Unregistered Business in India, upgrading to organization later); lean stack on Cloudflare Free + Vercel + Neon PostgreSQL + Sentry Developer; Swiss Hardware Atelier design system (`#EAE8E3`, `#111214`, `#FF5A1F` / WCAG AA `#C2410C` & `#B9380D`).

## Summary

mlopsde.me is an offline-first Edge AI control plane, static Go agent (`v0.8.0`), multi-silicon compiler, and Ed25519-signed `bsdiff4` delta OTA runtime built for computer vision, robotics, and industrial teams deploying models to NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, CoreML, and quantized GGUF + LoRA hardware.

The computed verdict from `founder-plan/compile.py` is **Profitable** (using the live **$99/mo Growth tier** baseline and clearly labeled infrastructure cost estimates). Each Growth subscription-month earns **$84.83 before fixed costs (86% contribution margin)**, breaks even at **1 subscription-month/day** against `$101/mo` estimated fixed costs, and projects **Year 1 operating profit of $31,872** on **$38,610** revenue (`$750` estimated startup spend earned back in **month 3**).

**Historical validation note:** the earlier simulated 20-buyer panel in `founder/panel/results.json` (`17 buy / 3 pass`, 85% buy rate) and board review in `founder/board.md` evaluated the prior `$149/mo` draft pitch; they remain unmodified as directional inputs and should be confirmed by real pilot customers at the live `$49 / $99 / $499` (`₹3,999 / ₹7,999 / ₹41,999`) ladder. *Simulated buyers and cost estimates are projections — not financial, legal, or tax advice.*

**Immediate priority this week:** paste the Stripe/Razorpay Test keys into Vercel to enable live checkout testing, verify Cloudflare Email Routing for `security@` / `dmarc@` / `hello@mlopsde.me`, resolve Razorpay Live Mode bank-name vs PAN KYC, and run a 5-device pilot on physical hardware with the published `v0.8.0` Go agent.

## What the board said

**Consensus Vote:** 3 FUND IF, 0 PASS, 0 REJECT  
**Average Score:** 8.2 / 10  
**Board Members:** Offers Lens (8.0/10), Monopoly Lens (8.5/10), Product Lens (8.0/10)

---

### 1. Top Shared Risks Identified Across the Board
These risks were flagged by multiple board members and must be addressed before commercial scaling:
1. **Trust and Enterprise Security Proof:** Edge device plant managers will not run an unfamiliar agent without verified SOC2 readiness, sandboxed execution, and an ironclad rollback guarantee.
2. **Distribution & Tier Conversion Velocity:** Free tier must act as a clear conversion funnel into the $149/mo and $999/mo plans, not a permanent parking lot for commercial users.
3. **Execution Focus & Silicon Dominance:** The company must dominate the NVIDIA Jetson and Raspberry Pi 5 ecosystem before attempting to support dozens of fragmented embedded targets.

---

### 2. Board Conditions Checklist
The board votes to fund the company subject to completing this actionable checklist:

- [x] **Flawless 5-Minute Developer Onboarding:** One-line terminal installation connects live device to web HUD within 15 seconds.
- [x] **Interactive Web Simulation:** 17 Silicon Twins simulator running on the web allows prospective buyers to trigger and verify the drift circuit breaker without needing physical hardware.
- [x] **Zero Mock Architecture:** Model upload uses real SHA-256 integrity checksums, bsdiff delta patching, and real mathematical KL-divergence calculations.
- [ ] **Zero-Downtime Rollback Guarantee:** Package an explicit SLA guarantee: 100% automated rollback in $<1$ second if model health gates fail, or that month's service fee is refunded.
- [ ] **Hardware Niche Dominance:** Publish authoritative performance and bandwidth benchmarks comparing MLOps.dev against AWS IoT Greengrass and Azure IoT Edge on Jetson Orin and RPi5.
- [ ] **Enterprise Gating:** Restrict automated canary gates, multi-stage rollout policies, and team RBAC to paid plans ($149/mo and $999/mo).

---

### 3. The Strongest Version of the Business
The board envisions MLOps.dev not as a generic MLOps platform, but as **"The Datadog + Cloudflare for Physical Edge AI Silicon."** Just as Cloudflare made web edge delivery instant and resilient with zero server management, MLOps.dev becomes the essential, ubiquitous control plane on every commercial camera, robotic arm, and smart IoT node worldwide. By combining delta binary delivery with mathematical circuit breakers, MLOps.dev turns edge model deployment from a high-stakes, nerve-wracking ordeal into a routine, automated non-event.

## The competition

### 1. Competitor Comparison

| Competitor | Type | Representative Pricing | Focus |
|---|---|---|---|
| **BalenaCloud** | Direct | Multi-tier per-device Linux fleet plans | Container orchestration for embedded Linux |
| **AWS IoT Greengrass** | Direct | Per-device + IoT Core/S3/egress | AWS-coupled edge runtime & components |
| **Azure IoT Edge** | Direct | Free agent + IoT Hub tiers | Azure-coupled container execution |
| **Edge Impulse** | Direct | Developer / Enterprise tiers | Embedded ML training & firmware flashing |
| **Weights & Biases** | Indirect | Per-seat cloud MLOps tiers | Experiment tracking & cloud registry |
| **DIY SSH / Ansible** | Substitute | `$0` license (high ops/downtime cost) | Manual scripts, SCP/rsync, cron jobs |

*(Competitor prices and feature tiers change frequently — verify live pricing pages before citing external quotes publicly.)*

---

### 2. Where `mlopsde.me` Sits (Live `PLAN_CATALOG`)
- **Free:** `$0` (`10` devices)
- **Starter Pro:** `$49/mo` / `₹3,999/mo` (`25` devices)
- **Growth:** `$99/mo` / `₹7,999/mo` (`50` devices — `$1.98/device/mo`)
- **Fleet / Team:** `$499/mo` / `₹41,999/mo` (`500` devices — `$1.00/device/mo`)

---

### 3. Core Differentiation
Generic Linux fleet managers pull large container images and have no ML-aware drift or canary rollback layer; cloud ML trackers don't ship signed, atomic OTA updates to physical boards. `mlopsde.me` owns the narrow gap in between:
- **Multi-silicon compilation** (TensorRT, Hailo-8 HEF, RK3588, OpenVINO, CoreML, GGUF + LoRA)
- **`97.1%` smaller Ed25519-signed `bsdiff4` delta OTA** with SHA-256 verification
- **Offline-first `<4 MB` static Linux Go agent (`v0.8.0`)** with atomic A/B slots and `<300ms` local rollback (`294ms` median on Jetson Orin)

## The buyer panel

**17 buy · 3 pass** (85% buy) out of 20 simulated buyers. Seed 46661, so the same cards can be dealt again.

These are simulated buyers, not customers. Use this to find objections and weak spots, then confirm the big ones with real people before you spend.

### By segment

| group | buyers | buy rate |
| --- | ---: | ---: |
| Industrial Manufacturing Plant Director | 8 | 100% |
| Smart Retail Systems Architect | 5 | 80%  (thin) |
| Robotics & Drone Startup Lead | 7 | 71%  (thin) |

### By buying behaviour

| group | buyers | buy rate |
| --- | ---: | ---: |
| PLG Self-Server | 4 | 100%  (thin) |
| Data Transfer Hawk | 4 | 100%  (thin) |
| Burned by Bad OTA | 5 | 100%  (thin) |
| ROI Pragmatist | 3 | 100%  (thin) |
| Security & Air-Gap Auditor | 4 | 25%  (thin) |

### By income

| group | buyers | buy rate |
| --- | ---: | ---: |
| $189,000 and up | 7 | 100%  (thin) |
| $155,000 to $189,000 | 7 | 86%  (thin) |
| under $155,000 | 6 | 67%  (thin) |

### Why they pass

| reason | buyers | in their words |
| --- | ---: | --- |
| trust | 3 | "We cannot connect factory cameras to a multi-tenant cloud without SOC2 verification and full air-gap guarantees." (P003) · "We cannot connect factory cameras to a multi-tenant cloud without SOC2 verification and full air-gap guarantees." (P011) |

### Why they buy

| reason | buyers | in their words |
| --- | ---: | --- |
| need | 9 | "Delta OTA patching down to 12MB and autonomous rollback in 300ms directly solves our biggest downtime nightmare." (P004) · "Delta OTA patching down to 12MB and autonomous rollback in 300ms directly solves our biggest downtime nightmare." (P005) |
| convenience | 4 | "Free Starter tier for 10 devices lets us test immediately with curl. $149/mo for 50 devices is an easy corporate card expense." (P002) · "Free Starter tier for 10 devices lets us test immediately with curl. $149/mo for 50 devices is an easy corporate card expense." (P007) |
| price | 3 | "At $149/mo for 50 devices, saving even one technician truck roll ($1,500) pays for the entire year of software." (P010) · "At $149/mo for 50 devices, saving even one technician truck roll ($1,500) pays for the entire year of software." (P014) |
| quality | 1 | "Offline-first SQLite caching and local KL-divergence drift calculation satisfies our air-gap compliance requirements." (P001) |

### What would flip a no

- Air-gapped on-premise enterprise control plane license.
- Air-gapped on-premise enterprise control plane license.
- Air-gapped on-premise enterprise control plane license.

Buyers say they would buy **1.0 times** in the first month on average.

20 buyers gave all four price answers. Run founder-pricing's van_westendorp.py on the answers folder.

## Pricing

### 1. Live Pricing Ladder (`sdk/server/billing.py` & `https://mlopsde.me/pricing`)

| Plan | USD / mo | INR / mo (India) | Devices | Storage Included | Compile Mins / mo |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Free** | `$0` | `₹0` | 10 | 2 GB | 30 |
| **Starter Pro** | `$49` | `₹3,999` | 25 | 25 GB | 200 |
| **Growth** | `$99` | `₹7,999` | 50 | 100 GB | 600 |
| **Fleet / Team** | `$499` | `₹41,999` | 500 | 500 GB | 3,000 |

- **Storage Overage Add-On:** `$0.08/GB` for hard-example ring-buffer storage (tracked via daily metering reconciliation).
- **Billing Rules:** 7-day soft-quota grace window at 80%/100% alerts; tiers unlock strictly upon verified Stripe or Razorpay backend webhooks (GST 18% on INR / SAC `998314`, 0% export on USD).

---

### 2. Historical Simulated Panel Note
The earlier 20-buyer simulated Van Westendorp run in `founder/panel/results.json` tested the previous `$149/mo` draft pitch (`PMC/OPP: $50.78`, `IPP: $150.00`, `PME: $399.26`, acceptable band `$50.78–$399.26/mo`). Current **Starter Pro (`$49`)**, **Growth (`$99`)**, and **Fleet / Team (`$499`)** should be re-validated against real pilot customers (or a fresh `/founder-consumer` panel run).

## The offer

### 1. Core Problems Solved
1. Over-the-air updates fail halfway over flaky cellular connections and brick remote hardware.
2. Models degrade silently from real-world sensor/lighting drift.
3. Multi-gigabyte container pulls blow past metered IoT data quotas.
4. Generic cloud IoT stacks take weeks of IAM/certificate setup.
5. Teams want verifiable signatures, read-only diagnostics, and clear tenant isolation.
6. Small robotics and CV teams cannot justify `$2,500+/mo` enterprise contracts.

---

### 2. Offer Stack

#### Core Tiers (`sdk/server/billing.py` & `https://mlopsde.me/pricing`)
- **Free (`$0/mo`):** Up to `10` devices, `2 GB` storage, `30` compile mins/mo.
- **Starter Pro (`$49/mo` / `₹3,999/mo`):** Up to `25` devices, `25 GB` storage, `200` compile mins/mo.
- **Growth (`$99/mo` / `₹7,999/mo`):** Up to `50` devices, `100 GB` storage, `600` compile mins/mo.
- **Fleet / Team (`$499/mo` / `₹41,999/mo`):** Up to `500` devices, `500 GB` storage, `3,000` compile mins/mo.
- **Storage Overage:** `$0.08/GB` with 7-day soft-quota grace window at 80%/100% alerts.

#### Built-In Technical Differentiators
1. **Multi-Silicon Compiler Profiles:** TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO IR, CoreML, and GGUF + LoRA.
2. **Cryptographic OTA & Reproducible Agent (`v0.8.0`):** Ed25519 signing, SHA-256 verification, atomic A/B symlink swaps, CycloneDX 1.5 SBOM.
3. **Read-Only SQL Copilot:** Sandboxed `SELECT`-only views with `LIMIT 100` and `2000ms` statement timeout.

#### Proposed Pilot Guarantee (To Confirm Before Publishing on Site)
- Before publishing a public refund guarantee on `/pricing`, confirm financial exposure and add legal wording aligned with `/refunds`.

---

### 3. Historical Simulated Notes
Earlier `founder/board/` and `founder/panel/` artifacts evaluated the prior `$149/mo` draft pitch and remain unchanged for traceability.

## The numbers

Every number below comes from the input file. Nothing is looked up or guessed.

### One subscription_month

| line | per subscription_month |
| --- | ---: |
| Price | $99.00 |
| Cloudflare & Edge Bandwidth (estimate) | -$3.50 |
| Managed PostgreSQL & Cache Share (estimate) | -$5.00 |
| Payment Processing (Stripe 2.9% + $0.30) | -$3.17 |
| Telemetry & Ring-Buffer Storage (estimate) | -$2.50 |
| **Contribution** (what each subscription_month leaves to pay the fixed costs) | **$84.83** (86%) |

### The margin that matters

Fixed costs: $101 a month (Hosting (Vercel Pro / Render baseline, estimate) $45, Observability & Monitoring (Sentry / logs, estimate) $26, Domain & Mail Routing (mlopsde.me, estimate) $10, CI/CD & Security Tooling (estimate) $20).

- **Break-even: 1 subscription_months a day.** Below that you lose money every month.
- **Profit margin at your plan** (2 a day): **84%** of every sale, after every cost.
- Capacity: 50 a day.

### Year 1, month by month

| month | subscription_months a day | revenue | profit | cumulative (after $750 startup) |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | $297 | $153 | -$597 |
| 2 | 0 | $594 | $408 | -$189 |
| 3 | 0 | $1,188 | $917 | $728 |
| 4 | 1 | $1,782 | $1,426 | $2,154 |
| 5 | 1 | $2,376 | $1,935 | $4,089 |
| 6 | 1 | $2,970 | $2,444 | $6,533 |
| 7 | 1 | $3,564 | $2,953 | $9,486 |
| 8 | 1 | $4,158 | $3,462 | $12,948 |
| 9 | 2 | $4,752 | $3,971 | $16,919 |
| 10 | 2 | $5,346 | $4,480 | $21,399 |
| 11 | 2 | $5,643 | $4,734 | $26,133 |
| 12 | 2 | $5,940 | $4,989 | $31,122 |

- **Year 1 operating profit: $31,872** on $38,610 of revenue.
- After the $750 startup spend: $31,122.
- Startup money earned back: month 3.
- Cash you need before it pays for itself: **$750**.

### What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 84% | 1 | $31,872 |
| Price -10% | 82% | 1 | $28,011 |
| Volume -20% | 84% | 1 | $25,255 |
| Unit costs +15% | 82% | 1 | $31,043 |

No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.

## Marketing

### 1. Positioning & Value Proposition
- **Positioning Statement:** For computer vision, robotics, and industrial AI teams managing distributed hardware, `mlopsde.me` is the offline-first Edge AI control plane that ships `97.1%` smaller Ed25519-signed `bsdiff4` deltas and rolls back failing models locally in `294ms`.
- **Category:** Edge AI Fleet Operations (Edge MLOps).
- **Core Hook:** *"Compile once. Never brick the edge."*

---

### 2. Unit-Economics Guardrails (Growth Tier `$99/mo` Baseline)
- Contribution per Growth subscription-month: **`$84.83`** (`86%`, per `founder/cfo.md`).
- Example LTV ceiling (estimate — validate retention with real cohorts): `12 months × $84.83 = $1,017.96` net contribution → target blended CAC `< $340` (`3:1`).
- Primary low-CAC developer channels:
  1. **Self-serve PLG wedge:** Free tier (`10` nodes), `curl -fsSL https://mlopsde.me/install.sh | sh`, and `v0.8.0` GitHub Release.
  2. **Technical deep dives (HN / Reddit / Dev.to):** binary delta patching, Ed25519 OTA safety, and multi-silicon benchmarks (`/benchmarks`).
  3. **Hardware communities:** NVIDIA Jetson, Hailo-8, Rockchip RK3588, and ROS ecosystems.
  4. **Direct founder outreach:** seed-stage robotics, warehouse vision, and inspection teams.

---

### 3. Launch Hooks
1. *"Compile once across 6 edge silicons, ship 97.1% smaller Ed25519-signed deltas, roll back in 294ms."*
2. *"Why pulling a multi-GB Docker image over 4G LTE breaks remote cameras."*
3. *"A `<4 MB` static Linux Go agent with CycloneDX SBOM and atomic A/B model slots."*
4. *"Offline-first telemetry buffering with a hard 500 MB SQLite WAL quota."*
5. *"Read-only SQL Copilot over your edge fleet — `SELECT`-only, `LIMIT 100`, `2000ms` timeout."*

---

### 4. First 30 Days Sequence
- **Days 1–7:** Activate Stripe/Razorpay Test webhooks, complete Razorpay Live KYC, and publish 5-device pilot benchmark notes.
- **Days 8–14:** Soft share on r/embedded, r/MachineLearning, and ROS Discourse linking `/benchmarks` and `/demo`.
- **Days 15–21:** Launch Show HN & Product Hunt pointing to `https://mlopsde.me` + `v0.8.0` GitHub Release.
- **Days 22–30:** Direct outreach to early CV/robotics teams converting Free (`10` nodes) → Starter Pro (`$49`/`₹3,999`) & Growth (`$99`/`₹7,999`).

## Brand

### 1. Brand Core & Promise
- **Brand Name:** mlopsde.me
- **Founder:** Raghunathareddy GR (Founder)
- **Legal Launch Entity:** Individual / Unregistered Business initially (planned upgrade to Pvt Ltd / organization post-validation).
- **Brand Promise:** *"Compile once. Never brick the edge. 97.1% smaller Ed25519-signed deltas with 294ms local rollback."*
- **Voice & Tone:** Direct, concrete, builder-to-builder, grounded in real silicon benchmarks and reproducible artifacts.

---

### 2. Visual Identity (Swiss Hardware Atelier)

| Color Token | Hex Code | Visual Role |
|---|---|---|
| **Stone Canvas** | `#EAE8E3` | Warm architectural canvas across marketing and console surfaces. |
| **Paper White** | `#FFFFFF` | Card, grid cell, and telemetry container surface. |
| **Ink Primary** | `#111214` | Primary typography, borders, and dark terminal frames. |
| **Signal Orange** | `#FF5A1F` | Brand marks, icons, accent dots, and focus indicators. |
| **WCAG AA Burnt Orange** | `#C2410C` / `#B9380D` | Primary `.cta-primary` buttons (`5.18:1` on white) and small accent text (`5.78:1` on white, `4.72:1` on `#EAE8E3`). |

- **Typography:** Self-hosted subsetted variable WOFF2 fonts: `Archivo` (headings, `wght 500–700`), `IBM Plex Sans` (body, `wght 400–700`), and `Chivo Mono` / `IBM Plex Mono` (code, indices, tabular telemetry).
- **Accessibility:** Lighthouse **`a11y=100`** on both Desktop and Mobile (strictly enforced `>= 95` in CI).

---

### 3. Domains, Releases & Digital Handles
- **Production Domain:** `https://mlopsde.me` (Cloudflare Free + `Full (strict)` TLS 1.2/1.3 + `_dmarc` + Email 2FA + Brotli + HTTP/3 + Turnstile).
- **GitHub Repository:** `https://github.com/Raghunath2604/Raghunath2604-mlops-dev`
- **Edge Agent Release:** `v0.8.0` (static CGO-free Go binaries, CycloneDX 1.5 SBOM, SHA-256 digests).
- **Security & Legal Contact:** `security@mlopsde.me` (`/.well-known/security.txt`, expires `2027-12-31`), `hello@mlopsde.me`.

## Operations

### 1. Automated Monitoring & Operating Routines
1. **Every 60 seconds — External Uptime Probe:** Sentry Uptime Monitor (`2933956`, `mlops-backend`) probes `GET https://mlopsde.me/readyz` (`15s` timeout, `100%` uptime across `584` recorded checks, avg `296ms`).
2. **Every 6 hours — Synthetic CI Probe:** GitHub Actions `health-probe.yml` verifies `/`, `/status`, `/api/healthz`, `/readyz`, 6 Pillars, and SDK tests.
3. **Daily 04:00 UTC — Live E2E Smoke:** GitHub Actions `playwright-smoke.yml` verifies signup/login, pricing, `/status`, `/v1/public/copilot`, and `/v1/compiler/compile`.
4. **Incident Response:** 5-minute runbooks live at `docs/runbooks/README.md` (DB Pool Exhaustion, Compiler Queue Backlog, Bad OTA Rollout, Signing Key Rotation) + `docs/runbooks/postmortem-template.md`.

---

### 2. Live Infrastructure Stack
- **Edge CDN, DNS & Security:** Cloudflare Free plan (`_dmarc`, SPF, DKIM, `Full (strict)` SSL/TLS, Always Use HTTPS, TLS 1.2 min / TLS 1.3 On, CT Monitoring alerts → `r25604423@gmail.com`, Email 2FA Active, Brotli, HTTP/3, Turnstile Managed widget).
- **Control Plane & Frontend Hosting:** Vercel (`mlops-dev`, Python `3.12` pinned, `psycopg2-binary==2.9.13`, `sentry-sdk==3.1.0`) + Render Blueprint (`render.yaml` / `sdk/server/render.yaml` aligned to `/readyz`; note `api.mlopsde.me` CNAME still points to a stale Render host).
- **Database:** Pooled Neon PostgreSQL (`~1.14–3.27ms` warm latency on `/readyz`, RLS policies enabled, append-only SHA-256 audit chain) + SQLite WAL ring-buffer on edge devices.
- **Error Tracking:** Sentry (`building-mlopsdeme`, EU `de.sentry.io`, `mlops-backend` + `mlops-frontend`, high-priority email alerts).
- **Transactional Email:** Live SMTP configured in Vercel Production (`email_provider: "smtp"`, `UNSUBSCRIBE_SECRET` active, RFC 8058 unsubscribe headers).
- **Billing Gateways (Test Mode prepared):** Stripe Sandbox webhook (`we_1UopWxCwhseAOU5tfeLXCskg`) + 3 USD monthly `STRIPE_PRICE_*` IDs and Razorpay Test Mode (`acc_UEQUpL0AfWfM2o`) + 3 INR monthly `RAZORPAY_PLAN_*` IDs saved in Vercel Production; secret keys & Razorpay Live Mode bank-name/PAN KYC still pending.

---

### 3. Operational Risk Register

| Risk | Severity | Probability | Mitigation |
|---|:---:|:---:|---|
| **Intermittent Edge Disconnects** | High | High | Local SQLite WAL ring-buffer with hard disk quota and offline-first sync. |
| **Cellular OTA Download Failure** | High | Medium | Ed25519 signature + SHA-256 checksum verification prior to atomic A/B symlink swap. |
| **Silent Model Drift** | High | High | Baseline sample-size validation + KL-divergence monitoring + `<300ms` local rollback. |
| **Cross-Tenant Data Leak** | Critical | Low | Server-side auth enforcement, PostgreSQL RLS, `org_id` scoping, read-only SQL Copilot role (`LIMIT 100`, `2000ms` timeout). |
| **Payment Gateway Activation Delay** | Medium | High | Dual-gateway architecture (Stripe USD + Razorpay INR/UPI Individual) prepared so either gateway can go live independently. |
| **Unrouted DMARC / Security Mail** | Medium | Medium | Verify Cloudflare Email Routing forwards `security@`, `dmarc@`, and `hello@mlopsde.me` to a monitored inbox. |

## Launch plan

### 1. Cheap Real-World Test First (5-Device Pilot)
Before spending on paid acquisition, run a 5-node pilot on physical hardware (e.g., Jetson Orin Nano / RPi5 + Hailo-8):
- **Pass criteria:**
  1. `curl -fsSL https://mlopsde.me/install.sh | sh` installs the signed `v0.8.0` static Go agent cleanly.
  2. `bsdiff4` delta OTA update verifies Ed25519 + SHA-256 and swaps atomically.
  3. Simulated fault triggers local rollback in `<300ms` without manual intervention.

---

### 2. Launch Readiness Checklist (Updated 2026-12-22)
- [x] Production site & control plane live at `https://mlopsde.me` (28 clean sitemap URLs, `a11y=100`, `seo=100`, `perf=98–100`).
- [x] Reproducible `v0.8.0` Go edge-agent GitHub Release published (3 binaries, CycloneDX 1.5 SBOM, SHA-256 digests).
- [x] All `67/67` SDK tests, `9/9` Playwright E2E tests, `8/8` parity checks, and Node 24 CI workflows verified.
- [x] Cloudflare `_dmarc`, `Full (strict)`, Always Use HTTPS, TLS 1.2 min, CT alerts, Email 2FA, Brotli, HTTP/3, and Turnstile widget live.
- [x] Sentry error tracking (`mlops-backend` + `mlops-frontend`) and 60s external uptime monitor (`2933956`) live.
- [x] Live SMTP transactional email active (`UNSUBSCRIBE_SECRET` configured).
- [x] Stripe Sandbox (`STRIPE_PRICE_*`) and Razorpay Test Mode (`RAZORPAY_PLAN_*`) recurring plans created and saved in Vercel.
- [ ] Paste `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` directly into Vercel (`Production`, Sensitive) and redeploy.
- [ ] Complete Razorpay Live Mode Individual KYC (resolve bank-account name mismatch vs personal PAN).
- [ ] Verify Cloudflare Email Routing forwards `security@`, `dmarc@`, and `hello@mlopsde.me`.
- [ ] Redeploy `mlops-dev-server` on the correct Render account (`RENDER_DEPLOY_HOOK`) or repoint/remove the stale `api.mlopsde.me` CNAME.
- [ ] Optional: add Better Stack secondary monitor across `/`, `/status`, `/api/healthz`, `/readyz`, and flip `TURNSTILE_ENFORCE=true` after verifying interactive login.

---

### 3. Public Launch Day & First 30 Days
- **T-0:** Publish Show HN, Product Hunt, and technical write-up linking `https://mlopsde.me`, `/benchmarks`, and `v0.8.0` GitHub Release.
- **Days 7 / 14 / 30 review targets (estimates to calibrate against real traffic):**
  - Funnel: `landing_view → install_copied → signup → first_node_connected → first_deploy` (tracked in `analytics.js`).
  - Watch: 0 bricked devices, `<300ms` rollback median, `/readyz` uptime `>= 99.9%`, first paying teams on Starter Pro (`$49`/`₹3,999`) and Growth (`$99`/`₹7,999`).

_The panel is simulated buyers and the numbers are projections from your inputs. Confirm demand with real customers and costs with real quotes before you spend. Not financial, legal or tax advice._
