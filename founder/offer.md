# mlopsde.me — Offer Architecture (Synced to Live `PLAN_CATALOG`)

## 1. Core Problems Solved
1. Over-the-air updates fail halfway over flaky cellular connections and brick remote hardware.
2. Models degrade silently from real-world sensor/lighting drift.
3. Multi-gigabyte container pulls blow past metered IoT data quotas.
4. Generic cloud IoT stacks take weeks of IAM/certificate setup.
5. Teams want verifiable signatures, read-only diagnostics, and clear tenant isolation.
6. Small robotics and CV teams cannot justify `$2,500+/mo` enterprise contracts.

---

## 2. Offer Stack

### Core Tiers (`sdk/server/billing.py` & `https://mlopsde.me/pricing`)
- **Free (`$0/mo`):** Up to `10` devices, `2 GB` storage, `30` compile mins/mo.
- **Starter Pro (`$49/mo` / `₹3,999/mo`):** Up to `25` devices, `25 GB` storage, `200` compile mins/mo.
- **Growth (`$99/mo` / `₹7,999/mo`):** Up to `50` devices, `100 GB` storage, `600` compile mins/mo.
- **Fleet / Team (`$499/mo` / `₹41,999/mo`):** Up to `500` devices, `500 GB` storage, `3,000` compile mins/mo.
- **Storage Overage:** `$0.08/GB` with 7-day soft-quota grace window at 80%/100% alerts.

### Built-In Technical Differentiators
1. **Multi-Silicon Compiler Profiles:** TensorRT, Hailo-8 HEF, Rockchip RK3588, OpenVINO IR, CoreML, and GGUF + LoRA.
2. **Cryptographic OTA & Reproducible Agent (`v0.8.1`):** Ed25519 signing, SHA-256 verification, BSP/driver ABI gating, atomic A/B symlink swaps, CycloneDX 1.5 SBOM (19 immutable GitHub Release assets).
3. **Read-Only SQL Copilot:** Sandboxed `SELECT`-only views with `LIMIT 100` and `2000ms` statement timeout.

### Proposed Pilot Guarantee (To Confirm Before Publishing on Site)
- Before publishing a public refund guarantee on `/pricing`, confirm financial exposure and add legal wording aligned with `/refunds`.

---

## 3. Historical Simulated Notes
Earlier `founder/board/` and `founder/panel/` artifacts evaluated the prior `$149/mo` draft pitch and remain unchanged for traceability.
