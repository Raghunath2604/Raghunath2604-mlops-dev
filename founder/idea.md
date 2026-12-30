# mlopsde.me

- **What it is:** Offline-first Edge AI control plane, static Go agent (`v0.8.1`), multi-silicon compiler profiles, Ed25519-signed `BSDIFF40` delta OTA (`99.77%` on uncompressed host ONNX weights; `7.32%` on zip `.pt`), BSP/driver ABI compatibility gate, and local `<300ms` rollback target (field-board CSVs pending) for NVIDIA Jetson, Hailo-8, Rockchip RK3588, OpenVINO, CoreML, and quantized GGUF + LoRA runtimes.
- **Who it is for:** AI/ML Engineering Leads, Computer Vision Founders, Robotics Architects, and Industrial IoT teams deploying models onto physical hardware outside the data center.
- **What it sells, at what price:**
  - **Free:** `$0/month` (up to `10` devices, `2 GB` storage, `30` compile mins/mo).
  - **Starter Pro:** `$49/month` / `₹3,999/month` (up to `25` devices, `25 GB` storage, `200` compile mins/mo).
  - **Growth:** `$99/month` / `₹7,999/month` (up to `50` devices, `100 GB` storage, `600` compile mins/mo).
  - **Fleet / Team:** `$499/month` / `₹41,999/month` (up to `500` devices, `500 GB` storage, `3,000` compile mins/mo).
  - **Usage Add-On:** `$0.08/GB` hard-example ring-buffer storage overage.
- **Where and how:** Live control plane at `https://mlopsde.me`, one-line installer (`curl -fsSL https://mlopsde.me/install.sh | sh` and `install.ps1`), immutable Go agent release (`v0.8.1` on GitHub Releases with 19 assets, CycloneDX 1.5 SBOM + SHA-256 checksums), Python SDK (`pip install mlops-dev`), and REST API.
- **Budget and constraints:** Bootstrapped by Founder Raghunathareddy GR (launching initially as Individual / Unregistered Business in India, upgrading to organization later); lean stack on Cloudflare Free + Vercel + Neon PostgreSQL + Sentry Developer; Swiss Hardware Atelier design system (`#EAE8E3`, `#111214`, `#FF5A1F` / WCAG AA `#C2410C` & `#B9380D`).
