# mlopsde.me — 5-Device Hardware Pilot Playbook

**Goal:** Convert early design partners into paying **Growth (`$99` / `₹7,999` per month)** customers by proving smaller signed deltas and automatic local rollback on their real boards within 14 days.

---

## 1. Ideal Pilot Profile
- Teams running **10–500** edge AI nodes (NVIDIA Jetson Orin/Nano, Hailo-8, Rockchip RK3588, OpenVINO IPCs, or Raspberry Pi 5).
- Already pushing updated vision or local LLM models over cellular/intermittent links.
- Experiencing failed updates, manual SSH/truck-roll recovery, or silent accuracy drift.

---

## 2. Outreach Templates (Send Directly — No Fluff)

### Cold Email (Subject: `Stopping failed OTA model updates on your Jetson / RK3588 fleet`)
> Hi {{first_name}},
>
> I'm building **mlopsde.me** (`v0.8.0`), an offline-first edge AI control plane for teams shipping ONNX/TensorRT/Hailo/RKNN models to remote hardware.
>
> Instead of pulling multi-GB containers over cellular links, it ships **Ed25519-signed `bsdiff4` deltas** (97.1% smaller in our tests), verifies SHA-256 checksums, swaps A/B slots atomically, and rolls back locally in **<300ms** (`294ms` median on Jetson Orin) if a health probe fails.
>
> I'm onboarding a few **5-device pilots** on the free tier (`https://mlopsde.me`) before teams move to Starter Pro (`$49`/`₹3,999`) or Growth (`$99`/`₹7,999`).
>
> Worth a 15-minute live rollout test on one test board this week?
>
> — Raghunathareddy GR  
> `https://mlopsde.me` · `hello@mlopsde.me`

### LinkedIn / X DM
> Saw your work on {{hardware_or_project}}. I shipped `mlopsde.me v0.8.0` — Ed25519-signed `bsdiff4` delta OTA + `<300ms` local rollback for Jetson / Hailo / RK3588. Open to testing it on 1–5 spare boards in a 14-day free pilot? `curl -fsSL https://mlopsde.me/install.sh | sh`

---

## 3. 14-Day Pilot Run Sheet

| Window | Milestone | Exit Check |
| --- | --- | --- |
| **Day 1** | Enroll 1–5 devices via `install.sh` (`v0.8.0`) + scoped device token (`mlops_dev_...`) | All boards heartbeating on `/dashboard`, SHA-256 & Ed25519 verified |
| **Day 2–3** | Push baseline model + tag `v1.0` | Active slot A serving inference; baseline latency & drift logged |
| **Day 4–7** | Ship minor update `v1.1` as `bsdiff4` delta | Measure actual delta bytes saved vs full artifact |
| **Day 8–10** | Inject intentional failing model / latency breach | Confirm automatic A/B rollback restores `v1.0` locally with recovery time recorded |
| **Day 11–13** | Disconnect WAN briefly & reconnect | Local inference continues; SQLite WAL buffer flushes on reconnect |
| **Day 14** | Pilot review call & quote | Share measured report; ask to move fleet to Starter Pro (`$49`/`₹3,999`) or Growth (`$99`/`₹7,999`) |

---

## 4. Tracking Metrics (Record Real Numbers Only)
- Devices enrolled vs target (out of 5)
- Actual `bsdiff4` delta size reduction (%) on partner model
- Actual local rollback recovery time (ms)
- Manual SSH / re-flash interventions avoided
- Conversion outcome (`Free` / `Starter Pro` / `Growth` / `Pass` + exact pass reason)
