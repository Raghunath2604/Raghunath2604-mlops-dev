# mlopsde.me — Brand Identity & Design System

## 1. Brand Core & Promise
- **Brand Name:** mlopsde.me
- **Founder:** Raghunathareddy GR (Founder)
- **Legal Launch Entity:** Individual / Unregistered Business initially (planned upgrade to Pvt Ltd / organization post-validation).
- **Brand Promise:** *"Compile once. Never brick the edge. 97.1% smaller Ed25519-signed deltas with 294ms local rollback."*
- **Voice & Tone:** Direct, concrete, builder-to-builder, grounded in real silicon benchmarks and reproducible artifacts.

---

## 2. Visual Identity (Swiss Hardware Atelier)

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

## 3. Domains, Releases & Digital Handles
- **Production Domain:** `https://mlopsde.me` (Cloudflare Free + `Full (strict)` TLS 1.2/1.3 + `_dmarc` + Email 2FA + Brotli + HTTP/3 + Turnstile).
- **GitHub Repository:** `https://github.com/Raghunath2604/Raghunath2604-mlops-dev`
- **Edge Agent Release:** `v0.8.0` (static CGO-free Go binaries, CycloneDX 1.5 SBOM, SHA-256 digests).
- **Security & Legal Contact:** `security@mlopsde.me` (`/.well-known/security.txt`, expires `2027-12-31`), `hello@mlopsde.me`.
