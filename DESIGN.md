# mlopsde.me Design System — Swiss Hardware Atelier (`v3`)

This document reflects the **live production design tokens** shipped in [atelier.css](frontend/web/src/styles/atelier.css) and [fonts.css](frontend/fonts/fonts.css).

## Core Principles
1. **Swiss Hardware Atelier Aesthetic:** Warm architectural stone canvas, crisp 1px hairlines, restrained signal-orange accents, and zero AI-slop neon gradients or glassmorphism clutter.
2. **Evidence-First Typography:** Editorial display contrast paired with tabular monospace numbers for telemetry, hashes, and benchmarks.
3. **Performance & Accessibility:** Variable subsetted self-hosted WOFF2 fonts (`?v=3`, `font-display: swap`), `CLS = 0`, WCAG AA contrast (`a11y = 100` in CI), and `prefers-reduced-motion` support across animations and SVGs.

## 1. Typography (`?v=3` Self-Hosted WOFF2)
| Role | Family | Token / Class | Notes |
| --- | --- | --- | --- |
| Display / Headings | `Space Grotesk` | `--font-display` / `.font-display` | Tight tracking (`-0.028em`), `text-wrap: balance` on `h1, h2` |
| Body / UI | `Inter` | `--font-sans` | `16px` base (`line-height: 1.5–1.6`), `-0.011em` tracking |
| Code / Telemetry | `JetBrains Mono` | `--font-mono` / `.font-mono-tech` | `font-variant-numeric: tabular-nums` |

Legacy CSS font names (`Archivo`, `IBM Plex Sans`, `Chivo Mono`, `IBM Plex Mono`) on secondary static HTML pages map to the same v3 WOFF2 assets via `@font-face` aliases in `frontend/fonts/fonts.css`.

## 2. Color Tokens (Warm Stone Light Palette)
| Token | Hex | Usage |
| --- | --- | --- |
| `--stone-canvas` | `#EAE8E3` | Primary page canvas (`band-stone`) |
| `--paper-white` | `#FFFFFF` | Cards, elevated panels, interactive controls |
| `--bone-surface` | `#F4F3EE` | Secondary alternating band (`band-bone`) |
| `--ash-well` | `#DFDDD6` | Subtle wells and secondary CTA backgrounds |
| `--ink-primary` | `#111214` | Primary text and high-contrast buttons |
| `--ink-secondary` | `#4D515A` | Body copy and descriptions |
| `--ink-muted` | `#565A63` | Captions, metadata, kickers (WCAG AA on stone) |
| `--signal-orange` | `#FF5A1F` | Brand marks, indicators, hairline ticks |
| Accent text (AA) | `#C2410C` / `#B9380D` | Inline accent words and eyebrows on light surfaces |
| `--status-healthy` | `#135D33` on `#DFF3E4` | Ready / online / verified states |
| `--status-degraded` | `#8C4706` on `#FEF1D8` | Thermal / drift warning states |
| `--status-rolled-back` | `#223B7C` on `#E3EAFC` | Rollback / slate KPI states |
| `--status-offline` | `#A8200D` on `#FDE2DD` | Critical / failed / offline states |

## 3. Spacing, Elevation & Borders
- **Scale:** `4px` / `8px` rhythm (`--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 24px`, `--space-6: 32px`, `--space-8: 48px`).
- **Hairlines:** `--hairline: rgba(17, 18, 20, 0.11)`, `--hairline-strong: rgba(17, 18, 20, 0.22)`.
- **Elevation:** `--elev-1: 0 2px 10px -4px rgba(17, 18, 20, 0.08)`, `--elev-2: 0 20px 50px -24px rgba(17, 18, 20, 0.18)`.
- **Controls:** Explicit `aspect-*` containers on all media, `min-w-0` wrapping inside mobile installer bars (`375px`), skeleton shimmer loaders (`.mlops-skeleton`), and `.mlops-empty-state` templates.

## 4. Layout & Accessibility Rules
- Zero horizontal scroll (`overflowX: false`) at `375×812`, `768×1024`, and `1440×900`.
- Strict heading order (no `h1 → h3` skips).
- Inline accent text never drops below `4.5:1` contrast against its surface.
- Dark code/terminal panels (`#090B0E` / `#111214`) use high-contrast text and copy-to-clipboard feedback.
