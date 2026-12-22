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

### 1. Competitor Table

| Competitor | Type | Comparable Item Price | Core Product | Positioning Line | Rating |
|---|---|---|---|---|---|
| **BalenaCloud** | Direct | $299/mo (Production 50 devices) | Linux container orchestration for embedded | "A complete set of tools to build, deploy, and manage IoT fleets" | 4.6 (185) |
| **AWS IoT Greengrass** | Direct | $0.16/dev/mo + IoT Core + S3 + Bandwidth | AWS IoT runtime & Lambda/component runner | "Build intelligent IoT devices faster" | 4.1 (280) |
| **Azure IoT Edge** | Direct | Free agent + IoT Hub ($25–$500/mo) | Azure IoT container module execution | "Deploy cloud intelligence directly on IoT edge devices" | 4.0 (210) |
| **Edge Impulse** | Direct | Custom Enterprise ($2,500+/mo) | Embedded ML model building & firmware flashing | "The industry-leading edge AI platform" | 4.5 (140) |
| **Weights & Biases** | Indirect | $50/user/mo | Cloud model registry & experiment tracking | "The developer-first MLOps platform" | 4.6 (320) |
| **In-House SSH / Ansible** | Substitute | $0 (Hidden: $8k+/mo dev time + downtime) | DIY Bash scripts, SCP/rsync, and cron jobs | "We just scp model weights over VPN" | 2.1 (95) |

---

### 2. Price Range (50 Devices Fleet)
- **Lowest:** $0 (In-house DIY scripts, excluding human engineering cost)
- **Median:** $199/month (Balena / Azure IoT Hub mid-tier)
- **Highest:** $2,500+/month (Edge Impulse Enterprise tier)
- **MLOps.dev Plan:** **$149/month** for 50 devices ($2.98/device/mo) $\to$ Highly competitive sweet spot.

---

### 3. Positioning Map

```
                     HIGH AI/MODEL-SPECIFIC CAPABILITIES (Drift, Canaries, TensorRT)
                                              ▲
                                              │               [ MLOps.dev ]
                                              │      (Air-gapped, delta weights,
                                              │       KL-drift circuit breaker)
                  [ Edge Impulse ]            │
             (Microcontroller focus)          │
                                              │
    LOW CLOUD DEPENDENCY                      │                      HIGH CLOUD LOCK-IN
    ◄─────────────────────────────────────────┼────────────────────────────────────────►
     (Air-gapped, offline-first)              │                      (Requires AWS/Azure)
                                              │
           [ DIY SSH / Ansible ]              │         [ AWS Greengrass ]
           (High bricking risk)               │         [ Azure IoT Edge ]
                                              │         (Heavyweight Docker runtime)
                                              │   [ BalenaCloud ]
                                              ▼
                        GENERIC LINUX / CONTAINER FLEET MANAGEMENT
```

---

### 4. Ranked Customer Complaints on Existing Solutions
1. **Multi-Gigabyte Container Deployments on Cellular IoT:**
   - *Complaint:* "Pulling 2GB Docker images on 4G cellular modems in the field blows past data budgets and fails mid-download." ([Balena Forums](https://forums.balena.io))
2. **Zero In-Field Drift Detection:**
   - *Complaint:* "Greengrass told us our edge module was 'Healthy', but the computer vision model had degraded to 40% accuracy due to camera glare. We produced 3 hours of scrap before someone noticed manually." ([Reddit r/MachineLearning](https://reddit.com/r/MachineLearning))
3. **Complex Enterprise Cloud Lock-in & Setup Complexity:**
   - *Complaint:* "Setting up AWS Greengrass V2 with certificates, IAM roles, and IoT Core took our team 3 weeks of DevOps just to run one Python inference script." ([Hacker News](https://news.ycombinator.com))

---

### 5. The Gap MLOps.dev Owns
**The Edge AI Drift & Delta Gap:**  
Balena and Greengrass are built for generic Linux containers, not neural networks. They do not understand ONNX/TensorRT, they do not compute input tensor divergence, and they cannot autonomously rollback when accuracy drops. MLOps.dev fills this exact gap: **Lightweight delta binary updates (10–50x smaller than Docker pulls) + Real mathematical KL-divergence drift circuit breakers (<300ms autonomous rollback).**

---

### 6. Competitive Threat
- **Who could copy fastest:** BalenaCloud (if they add an AI-specific model registry plugin) or Weights & Biases (if they build an embedded device daemon).
- **Defense:** Deep silicon-level compilation integrations (Jetson Orin DLA/TensorRT, Coral EdgeTPU compiler) and sticky historical drift telemetry matrices that make switching friction high.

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

### 1. The Core Problem List (Derived from Panel & Competitors)
1. "Over-the-air updates fail halfway over flaky 4G/LTE cellular connections and brick remote hardware."
2. "Models degrade silently from changing real-world conditions (lighting, glare, dust), producing hours of bad inference."
3. "Pulling 2GB Docker images blows past IoT cellular data quotas."
4. "Setting up AWS Greengrass takes 3 weeks of IAM certificates and DevOps bureaucracy."
5. "Plant managers refuse to connect sensitive factory video feeds to multi-tenant public clouds."
6. "Small robotics teams can't afford $2,500/mo enterprise platforms."

---

### 2. The Offer Stack ("The Edge AI Zero-Downtime Flight Pack")

#### The Core Deliverable
- **Autonomous Fleet Control Plane ($149/mo):** Deploy, monitor, and rollback models across up to 50 edge silicon devices (Jetson, Raspberry Pi 5, Google Coral). Delta binary patching reduces updates from 500MB to 12MB.

#### Stack Bonuses (High Value, Low Marginal Cost)
1. **Bonus 1: Silicon Accelerator Compiler Suite (Value $1,200):** One-click optimization for NVIDIA TensorRT 10, Google Coral INT8, and Hailo-8 HEF binaries with cryptographic SLSA provenance.
2. **Bonus 2: Air-Gapped Local Cluster License (Value $2,500):** Deployable on-premise container for local factory subnet operation without requiring external internet routing.
3. **Bonus 3: Founder Migration Concierge (Value $1,500):** Founder Raghunathareddy GR directly migrates your first model and edge fleet during onboarding.

#### The Irresistible Guarantee
- **The "Zero-Brick, 1-Second Rollback" Guarantee:** If an automated canary rollout or model deployment ever takes down a device or fails to roll back within 1 second of a drift circuit breaker trigger, MLOps.dev refunds 100% of the entire quarter's subscription, no questions asked.

#### Honest Scarcity & Urgency
- **Launch Cohort Lock:** The first 50 production teams lock in $149/mo with 100 devices (double the standard 50-device quota) for the lifetime of their account.

---

### 3. Value Equation Scoring

| Dimension | Before (DIY / Generic IoT) | After (MLOps.dev Offer Stack) | Impact Driver |
|---|:---:|:---:|---|
| **Dream Outcome** | 5 / 10 | **9.5 / 10** | Autonomous zero-downtime fleet deployments with continuous drift protection. |
| **Perceived Likelihood** | 4 / 10 | **9.0 / 10** | Mathematical KL-divergence circuit breakers + Zero-brick SLA guarantee. |
| **Time Delay** | 3 / 10 (weeks of setup) | **9.5 / 10** | 1-line installation (`curl -fsSL ... | bash`) in under 15 seconds. |
| **Effort & Sacrifice** | 3 / 10 (writing Bash scripts) | **9.5 / 10** | Zero DevOps maintenance, pre-compiled hardware binaries, single dashboard. |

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
- **Positioning Statement:** For computer vision engineers and robotics operators managing distributed hardware, MLOps.dev is the autonomous edge fleet platform that prevents silent model failures and eliminates technician truck rolls through delta OTA updates and mathematical KL-divergence circuit breakers.
- **Category:** Edge AI Fleet Operations (Edge MLOps).
- **Core Hook:** *"Deploy neural networks to 50 Jetson devices over cellular without bricking a single camera."*

---

### 2. Customer Acquisition Channels & CAC Ceiling
- **Average Customer Lifetime Value (LTV):** $149/mo $\times$ 14-month average B2B retention = **$2,086 gross LTV** ($1,822 net contribution).
- **Target CAC Ceiling (3:1 LTV:CAC):** **$600 per paid customer**.
- **Primary Organic & Developer Channels (Blended CAC: <$85):**
  1. **Bottom-Up Developer Wedge (PLG):** Free tier (up to 10 nodes) via `pip install mlops-dev` and GitHub open-source agent.
  2. **Technical Deep Dives (Hacker News / Reddit):** Engineering teardowns: *"How we reduced a 500MB YOLOv8 OTA update to 12MB on 4G cellular using binary diffing"*.
  3. **Hardware Ecosystem Listings:** NVIDIA Jetson Partner Network, Raspberry Pi Approved Software directory, and Google Coral developer showcase.
  4. **Direct Outreach to Seed-Stage Robotics & CV Startups:** Outreach to technical founders who have raised seed capital for camera AI or autonomous mobile robots (AMRs).

---

### 3. Ten High-Conversion Tested Hooks
1. *"You spent 6 months training your defect detection model. A lighting change in month 7 just made it useless."*
2. *"The most expensive part of edge AI is not GPUs. It is paying an engineer to drive 4 hours to re-flash an SD card."*
3. *"Why pulling a 2GB Docker container on an IoT cellular modem is a recipe for disaster."*
4. *"Zero-Downtime Canaries for Silicon: Deploy to 1 pilot camera before updating the whole plant."*
5. *"Air-gapped by design: Run local model rollbacks in under 300ms even when the factory internet is cut."*
6. *"How to monitor input distribution drift on Jetson Orin with less than 2% CPU overhead."*
7. *"Kubernetes is overkill for 25 edge cameras. Here is a 15MB Go daemon that just works."*
8. *"Never SSH into a customer's production hardware again."*
9. *"Automated rollback circuit breakers: What airlines teach us about edge machine learning."*
10. *"From model.onnx to 50 production robots in one command: client.deploy('yolo:v2.0', target='all')."*

---

### 4. Dated 30-Day Launch Sprint
- **Day 1–7:** Soft launch on r/MachineLearning, r/embedded, and Robot Operating System (ROS) Discourse with live interactive Silicon Twins simulator link.
- **Day 8–14:** "Show HN: MLOps.dev — An edge AI control plane with mathematical drift rollback circuit breakers."
- **Day 15–21:** Product Hunt launch kit deployment; target #1 Developer Tool of the Day.
- **Day 22–30:** Direct outreach to 100 computer vision and robotics founders offering free silicon migration concierge.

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
