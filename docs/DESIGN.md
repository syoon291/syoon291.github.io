---
owns:
  - showcase.css
  - favicon.svg
  - fonts/**
  - img/tokyo.avif
  - img/tokyo.jpg
status: current
---

# syoon291.github.io — Design System (`DESIGN.md`)

The portfolio pairs an editorial masthead and an illustrated Tokyo skyline with a gallery of working examples. See [Architecture](architecture.md) for preview behavior and security.

## 1. Palette & Editorial Warmth

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | `#faf8f4` | `#12110f` | Warm editorial paper / dark ink canvas |
| `--surface` | `#ffffff` | `#1b1a17` | Controls and tool panels |
| `--surface-2` | `#f2eee7` | `#24221e` | Quiet secondary pills, table headers, segmented tracks |
| `--ink` / `--muted` | `#1b1915` / `#6b655b` | `#f1ece4` / `#a39b8e` | High-legibility copy & metadata |
| `--accent` / `--accent-soft` | `#b8382c` / `#f7e3df` | `#f07264` / `#3a2320` | Vermilion signature highlight |

## 2. Typography & Showcase Rhythm

- **Display (`--serif`)** uses Instrument Serif with italic emphasis in headlines.
- **Body (`--sans`)** uses Inter with system fallbacks. Keep the local WOFF2 files and both font licenses together in `fonts/`.
- **Labels (`--mono`)** use system monospace. Use tabular numerals for financial tables and calculator readouts.
- **Artwork** pairs `favicon.svg` with an original generated Tokyo illustration in `img/tokyo.avif`. The JPEG fallback doubles as the social preview.

## 3. Navigation & Gallery

- The sticky masthead shows inline navigation and a theme toggle. At 780px and below, a menu dialog replaces the links when available. Otherwise the links wrap in a static header.
- The two-column gallery becomes one column at 900px and below. The illustration stacks with the introduction at 740px. Grid and List buttons expose their selected state with `aria-pressed`. Each grid card uses a pastel background in light mode and a deeper tint in dark mode. Keep simulated phone screens legible in both.
- In Grid above 900px, Side Trips spans both columns. Its dashed route sits beside a phone showing the local Odori Park photo and tabular stop times. Use the travel card’s mint `--wash` and pine `--tint`. Hide the route at smaller widths and all travel artwork in List.
- Keep visible accent focus rings and themed links. Test keyboard navigation, Escape and focus return in both dialogs. At 320×568, check both layouts, the menu and preview controls for clipping and horizontal overflow.

## 4. Motion & Guardrails

- Enable cross-document view transitions and card hover motion only when reduced motion is off. Keep the masthead’s `site-nav` transition name. Animate transforms and opacity for movement.
- Keep examples fictional. Never publish private media, personal records or secrets.
