# Design System — mlopsde.me (`v9` Flight Deck: Night → Dawn)

Original visual language for **mlopsde.me** — built from first principles around physical Edge AI fleets and our swift mark (**Ignition Vermilion `#FD562A`**). Zero borrowed consumer-appliance palettes.

## 1. Locked Design System & 60-30-10 Color Rule

| Role | Share | Night (Hero & Flight Deck) | Day (Proof, Specs, Docs, Console) | Purpose |
| :--- | :---: | :--- | :--- | :--- |
| **Dominant Surface** | **60%** | `#0A0D12` (Carbon Night) | `#F6F7F9` (Alabaster Day) | Calm spatial canvas; scrubs smoothly Night → Dawn via GSAP ScrollTrigger. |
| **Structural Surface & Ink** | **30%** | `#121824` card · `rgba(255,255,255,0.10)` border · `#F2F4F8` ink | `#FFFFFF` card · `#E2E6EC` border · `#0D0F12` ink | Cards, sidebars, tables, navigation chrome, primary obsidian CTAs. |
| **Single Brand Accent** | **10%** | `#FD562A` (Ignition Vermilion) | `#FD562A` (hover `#E2461C`) | Brand mark, focus rings, scroll progress, active indicators, key pill actions. |

Semantic status colors (`#10B981` healthy, `#F59E0B` warning, `#EF4444` fault) are reserved strictly for live telemetry indicators and badges.

## 2. Strict 8-Point Spacing Grid
All layout padding, margins, card gaps, button heights, and section vertical rhythm are multiples of `8px`:
`8px` (`--sp-1`) · `16px` (`--sp-2`) · `24px` (`--sp-3`) · `32px` (`--sp-4`) · `48px` (`--sp-6`) · `64px` (`--sp-8`) · `80px` (`--sp-10`) · `96px` (`--sp-12`) · `128px` (`--sp-16`).

- Header height: `72px` landing / `64px` inner pages (`padding-top: 104px` clearance on fixed-header pages).
- Card padding: `24px` compact / `32px` standard.
- Section rhythm: `80px` mobile / `96px–128px` desktop.
- Control heights: `40px` compact / `48px` primary CTA.

## 3. Harmonious 3-Voice Type Scale (Self-Hosted, Zero CDN)
- **Display (`--font-display`):** `Space Grotesk` (`600`/`700`, `space-grotesk-latin.woff2`)
  - Hero H1: `clamp(2.75rem, 5.2vw, 4.5rem)` · line-height `1.05` · tracking `-0.035em`
  - Section H2: `clamp(2rem, 3.6vw, 3rem)` · line-height `1.10` · tracking `-0.028em`
  - Card H3: `1.25rem` (`20px`) · line-height `1.30` · tracking `-0.018em`
- **UI & Body (`--font-sans`):** `Inter` (`400`/`500`/`600`, `inter-latin.woff2`)
  - Body: `1rem` (`16px`) · line-height `1.65` · max measure `62ch`
- **Specs & Telemetry (`--font-mono`):** `JetBrains Mono` (`tabular-nums`, `jetbrains-mono-latin.woff2`)
  - Label / Eyebrow: `0.6875rem` (`11px`) uppercase · tracking `0.12em`

## 4. Radii & Elevation
- Controls & inputs: `8px`
- Standard cards & panels: `16px`
- Hero 3D hardware planes: `24px`
- Capsule CTAs & status pills: `9999px`

## 5. Interactive Motion Architecture
- **Three.js 3D Hero (`Hero3DCanvas.jsx`):** Real WebGL scene with 3 chamfered, floating edge-compute cards (`Slot A · Active`, `ABI Gate · Ed25519`, `Slot B · Delta 99.77%`) rendered with high-DPI `CanvasTexture` telemetry UI, damped cursor parallax tilt, hover elevation, vermilion rim lighting, and click-to-focus inspection. Includes full `dispose()` cleanup, capped DPR (`<= 2`), and CSS 3D fallback when WebGL is unavailable or `prefers-reduced-motion` is enabled.
- **GSAP ScrollTrigger — Night → Dawn (`useNightToDawn.js`):** Scrubs CSS surface/ink/border custom properties continuously from Carbon Night (`#0A0D12`) through Pre-Dawn Steel (`#1B2433` → `#CBD5E1`) to Alabaster Day (`#F6F7F9`) with a soft vermilion horizon glow rising smoothly as you scroll.
- **Tactile Micro-Interactions:** Press detents (`scale(0.97)`), `Copy → Check` morphing command pill with vermilion ring pulse and toast, magnetic hover lift on primary CTAs, click-responsive 3D hero card selector pills, smooth scroll-progress hairline, and universal `#FD562A` keyboard focus rings.

## 6. Honesty & Accessibility Guardrails
- Preserves Playwright contract (`.cta-primary` obsidian `rgb(13, 15, 18)` on daylight sections, `#nav.scrolled`, `#compiler`, `#comparison`).
- Honors `prefers-reduced-motion: reduce` everywhere (static high-contrast fallback, no forced motion).
- Discloses `99.77%` uncompressed host ONNX (`7.32%` zip `.pt`), `target_manifest_profile`, and pending physical field-board CSVs.
