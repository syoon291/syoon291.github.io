# syoon291.github.io — Design System (`DESIGN.md`)

Editorial, App-Store-inspired personal portfolio hub showcasing Steven Yoon's daily-use PWAs (`Nihongo Ears`, `genki`, `Freedom Calculator`, `tane`, `shiori`). Built with zero JS frameworks, strict per-page CSP meta tags, and progressive modern CSS.

## 1. Palette & Editorial Warmth

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | `#faf8f4` | `#12110f` | Warm editorial paper / dark ink canvas |
| `--surface` | `#ffffff` | `#1b1a17` | App showcase & project cards |
| `--surface-2` | `#f2eee7` | `#24221e` | Quiet secondary pills, table headers, segmented tracks |
| `--ink` / `--muted` | `#1b1915` / `#6b655b` | `#f1ece4` / `#a39b8e` | High-legibility copy & metadata |
| `--accent` / `--accent-soft` | `#b8382c` / `#f7e3df` | `#f07264` / `#3a2320` | Vermilion signature highlight |

## 2. Typography & Showcase Rhythm

- **Display (`--serif`):** Instrument Serif for hero headlines (`clamp(40px, 8vw, 64px)`) and section titles (`36px`).
- **UI & Body (`--sans`):** Inter + system SF Pro fallback (`17px/1.65` desktop, `16px` mobile).
- **Numerals:** `font-variant-numeric: tabular-nums` on financial tables, years, and calculator readouts.

## 3. Native Polish & Motion

- **Cross-Document View Transitions:** `@view-transition { navigation: auto; }` gives every page-to-page navigation (`/`, `/about/`, `/work/`, `/skills/`, `/contact/`, `/tools/freedom/`) a seamless fade/glide with pinned translucent nav bar (`view-transition-name: site-nav`).
- **Liquid Glass Sticky Nav & Slide-Over Drawer:** `backdrop-filter: saturate(180%) blur(22px)` header; `@starting-style` + `transition-behavior: allow-discrete` spring drawer on `#site-menu` with blurred backdrop.
- **App Showcase Cards (`.app`):** Tactile CSS `linear()` spring hover/press elevation, concentric radii (`20px` card, `14px` phone preview bezel with subtle hardware shadow), and clean arrow motion—disabled cleanly under `prefers-reduced-motion: reduce`.

## 4. Guardrails

- Strict CSP meta tag on every HTML page; no third-party analytics or ad scripts.
- Never link private media projects or personal secrets on this public site.
