mlopsde.me — Offline-first Edge AI control plane, static Go agent (v0.8.1), multi-silicon compiler profiles, and Ed25519-signed BSDIFF40 delta OTA runtime.
One-line agent install: curl -fsSL https://mlopsde.me/install.sh | sh
Atomic delta OTA updates (99.77% smaller on uncompressed host ONNX weights; 7.32% on zip .pt) with Ed25519/SHA-256 verification and BSP/driver ABI gating.
If inference warmup or drift checks breach, the agent rolls back A/B slots locally (target <300ms; physical field-board CSV logs pending).
Pricing: Free $0 (10 devices) · Starter Pro $49/₹3,999 (25 devices) · Growth $99/₹7,999 (50 devices) · Fleet/Team $499/₹41,999 (500 devices) + $0.08/GB storage overage.
Offline-first and SQLite WAL buffered — edge inference continues uninterrupted during WAN outages.
