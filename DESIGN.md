# Design System — mlopsde.me (`v8` Industrial Hardware Showroom + 3D Scroll)

Calibrated against the live inch-by-inch technical teardown of `atomberginnovation.com` (exact color tokens, typography scale, polarity rhythm, studio backdrops) and extended with features Atomberg lacks: a scroll-driven 3D exploded compute module stage, zero-flash crossfading multi-`<video>` chapter reel, distinct real-board studio photography, contextual hover photo reveals, and a complete legal/developer footer.

## Polarity & Exact Measured Color Palette
- **Pure Studio White (`#FFFFFF`):** Header, Innovation Hub cutaway + KPIs, 3D Exploded Stage, Industries split, Pricing cards, Light sections.
- **Deep Slate Charcoal (`#232529`):** Proof strip, Full Stack Solutions, Core Silicon Bento, Compiler Matrix, Footer.
- **Obsidian Hero Scrim & Primary CTA (`#0D0F12`):** Hero backdrop, `.cta-primary` rounded-full pill (preserves `rgb(13, 15, 18)` Playwright contract).
- **Soft Cool Surface (`#F7F7F9`):** Pilot Contact close band (`#get-in-touch`), neutral card fills.
- **Signal Amber (`#FDB913`):** Highlight pills (`amber-pill`), primary navbar CTA, active chapter bar, active industry border rail, scroll progress hairline (`11.2:1` AAA contrast with `#0D0F12` ink).
- **Warm KPI Amber (`#F7A83E`):** Oversized KPI numerals (`4.5 MB`, `99.77%`, `6`), active chapter tab label, dark editorial headline.
- **Brushed-Metal Studio Tile Backdrop:** `linear-gradient(180deg, #A0A0A0 0%, #525252 52%, #212121 100%)` (or luminous `#F0F2F5 -> #C5CBD4 -> #828994` for `multiply` hardware plates) under `linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(20,16,16,0.82) 100%)` scrim.
- **Neutral Hairlines & Inks:** `#E5E5E5` header border, `#ECE6E4` KPI/accordion dividers, `#D4D4D4` input border, `#4B505A` secondary copy, `#FFF4F4` proof-strip ink.

## Typography (3 Self-Hosted Roles, Zero External Font CDN)
- **Display & Headings (`--font-display`):** `Space Grotesk` (`700` bold / `600` semibold, self-hosted `space-grotesk-latin.woff2`) — mirrors Atomberg's geometric display tension (`SpockEssFont`) for H1, H2, highlight pills, KPI numerals, card titles, chapter tabs, and CTAs.
- **Body & UI (`--font-sans`):** `Inter` (`400`/`500`/`600`, self-hosted `inter-latin.woff2`) — mirrors crisp humanist grotesk readability (`FoundersGroteskFont`) for paragraphs, accordion descriptions, form inputs, and navigation.
- **Specs & CLI (`--font-mono`):** `JetBrains Mono` (`tabular-nums`, self-hosted `jetbrains-mono-latin.woff2`) — reserved strictly for CLI commands, compiler matrix rows, and artifact hashes.

## Motion & 3D Scroll Principles (Zero External Motion Deps)
- **Zero Wheel Hijacking:** Native compositor scroll only (`rAF`-throttled passive listener publishing CSS vars).
- **3D Exploded Hardware Stage:** Sticky viewport showcase (`220vh` track) separating chassis, thermal, PCB, and agent layers via GPU-composited `perspective(1400px) translate3d(...) rotateX(...)` synced to scroll progress.
- **Zero-Flash Multi-Video Reel:** All 4 `<video>` chapter elements stay mounted and crossfade `opacity` (eliminating Atomberg's blank-frame grey flash and `ERR_ABORTED` refetches).
- **Core Silicon Hover Reveal:** Studio board renders smoothly crossfade to real deployment photography while text lifts `-14px` to reveal runtime specs.
- **Progressive Accessibility:** Every scroll reveal, count-up, pill wipe, and 3D transform honors `prefers-reduced-motion: reduce`.

## Asset Uniqueness & Honesty Guardrails
- Zero image reuse between `#solutions` (4 system cards) and `#silicon` (5 distinct physical board renders in `/studio/boards/`).
- Zero stale `v0.8.0`, `97.1%`, `294ms measured`, or legacy orange `#FF5A1F` hero video overlays.
- Always disclose `99.77%` host ONNX (`7.32%` zip `.pt`), `target_manifest_profile`, and pending physical field-board CSVs.
