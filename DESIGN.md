# mlopsde.me Design System — Swiss Hardware Atelier (`v4`)

This document reflects the **live production design tokens** shipped in [atelier.css](frontend/web/src/styles/atelier.css), [atelier-theme.css](frontend/atelier-theme.css), and [fonts.css](frontend/fonts/fonts.css), refined against Series A/B infrastructure benchmarks (Tailscale, Modal, Depot, Trigger.dev).

## Core Principles
1. **Swiss Hardware Atelier (`v4`):** Solid warm-stone architectural bands (`#EAE8E3` / `#F5F4F0` / `#FFFFFF`), one canonical `rgba(17, 18, 20, 0.09)` hairline, restrained `#C2410C` AA terracotta accent, zero double-boxed frames, zero crosshair clutter.
2. **Medium-Weight Editorial Poise:** Display headings use `Space Grotesk` at **`500` weight** with tight `-0.03em` to `-0.036em` tracking and balanced wrapping; telemetry uses tabular `JetBrains Mono`.
3. **One Radius Grammar Everywhere:** React marketing pages, interactive console, and static HTML docs/legal pages share `6px` controls, `8px` cards, and `10px` featured stages.
4. **Performance & Accessibility:** Subsetted self-hosted WOFF2 fonts (`?v=3`/`?v=4`, `font-display: swap`), `CLS = 0`, WCAG AA contrast (`a11y = 100` in CI), and `prefers-reduced-motion` support.

## 1. Typography (`?v=3` / `?v=4` Self-Hosted WOFF2)
| Role | Family | Token / Class | Notes |
| --- | --- | --- | --- |
| Display / Headings | `Space Grotesk` | `--font-display` / `.font-display` | Weight `500`, tracking `-0.03em` to `-0.036em`, `text-wrap: balance` on `h1, h2` |
| Body / UI | `Inter` | `--font-sans` | `15.5–16px` base (`line-height: 1.55–1.6`), `-0.011em` tracking |
| Code / Telemetry | `JetBrains Mono` | `--font-mono` / `.font-mono-tech` | `font-variant-numeric: tabular-nums` |

Legacy CSS font names (`Archivo`, `IBM Plex Sans`, `Chivo Mono`, `IBM Plex Mono`) in `frontend/fonts/fonts.css` alias directly to the same WOFF2 files with zero extra downloads.

## 2. Color Tokens (Warm Stone Light Palette)
| Token | Hex | Usage |
| --- | --- | --- |
| `--stone-canvas` | `#EAE8E3` | Primary landing canvas (`band-stone`) |
| `--bone-surface` | `#F5F4F0` | Alternating band (`band-bone`) & static page canvas |
| `--paper-white` | `#FFFFFF` | Cards, elevated panels, interactive controls |
| `--ash-well` | `#DFDDD6` | Subtle wells |
| `--ink-primary` | `#111214` | Primary text, dark buttons, active states |
| `--ink-secondary` | `#4D515A` | Body copy |
| `--ink-muted` | `#565A63` | Captions, metadata, kickers (WCAG AA on stone) |
| `--signal-orange` | `#FF5A1F` | Brand mark & dark-surface indicator dots |
| `--accent-terracotta` | `#C2410C` | Primary AA CTA fill & inline hero accent word (hover `#9A3412`) |
| `--status-healthy` | `#135D33` on `#DFF3E4` | Ready / online / verified |
| `--status-degraded` | `#8C4706` on `#FEF1D8` | Thermal / drift warning |
| `--status-rolled-back` | `#223B7C` on `#E3EAFC` | Rollback / slate KPI |
| `--status-offline` | `#A8200D` on `#FDE2DD` | Critical / failed / offline |

## 3. Radii, Borders, Spacing & Elevation
- **Radii:** `--radius-control: 6px` (buttons, inputs, toggles), `--radius-card: 8px` (cards, tables, panels), `--radius-stage: 10px` (video showcase, architecture stage, WebGL ribbon).
- **Hairline:** `--hairline: rgba(17, 18, 20, 0.09)`, `--hairline-strong: rgba(17, 18, 20, 0.16)`.
- **Buttons:** Unified `h-10` (`40px`), `rounded-[6px]`, `font-medium` (`500`) across `.cta-primary`, `.cta-ink`, and hairline ghost `.cta-ash`.
- **Section Pacing:** `py-20 md:py-28` solid alternating bands.
- **Elevation:** `--elev-1: 0 1px 2px rgba(17, 18, 20, 0.04), 0 8px 24px -16px rgba(17, 18, 20, 0.12)`.

## 4. Layout & Accessibility Rules
- Zero horizontal scroll (`overflowX: false`) at `375×812`, `768×1024`, and `1440×900`.
- Strict heading order (`h1 → h2 → h3`).
- `dashboard.html` retains `#F5F4F0` (`rgb(245, 244, 240)`) body canvas verified by `tests/ui.spec.js`.
- `.cta-primary` retains `#C2410C` (`rgb(194, 65, 12)`) fill verified by `tests/ui.spec.js`.
