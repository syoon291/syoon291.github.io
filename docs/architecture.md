---
owns:
  - index.html
  - site.css
  - site.js
  - about/**
  - contact/**
  - work/**
  - skills/**
  - tools/**
  - workout/**
  - .github/**
status: current
---

# Architecture

Static personal portfolio and tools hub hosted on GitHub Pages. Plain HTML, CSS, and JavaScript with no build step and no external JavaScript dependencies.

## Surfaces

| Path | Role |
| --- | --- |
| `index.html`, `site.css`, `site.js` | Home page (Apps & Projects; the tane card opens the sample library at `?demo=1#today` without account setup), theme toggle (`light`/`dark`), accessible dialog menu. |
| `about/`, `work/`, `skills/`, `contact/` | Static profile pages sharing `site.css` and `site.js`. |
| `tools/freedom/` | Browser-only financial independence calculator (`freedom.js`). Switching monthly/yearly spending converts the display, not the underlying annual total. Only editing the spending input replaces that total, so toggling units never compounds rounding. |
| `workout/` & `workout/legacy/` | Legacy Liftlog pages (vendored Bootstrap 5.2.3 & Font Awesome 6.3.0; primary app is now `genki`). |

## Doc Index

- [DESIGN.md](DESIGN.md) — visual system and responsive layout.
- [worklog/](worklog/) — release entries by PR.

## Same-Origin Security

Because personal PWAs (`genki`, `nihongo`, `tane`, `shiori`) share the `syoon291.github.io` origin and keep sync tokens in IndexedDB:

- Every HTML page sets a `Content-Security-Policy` `<meta>` restricting scripts to `'self'` (plus the small inline theme bootstrap), styles to `'self'` and Google Fonts, and blocking third-party scripts or objects (`object-src 'none'`).
- `.github/workflows/checks.yml` runs `.github/scripts/check_no_remote_scripts.py` and `.github/scripts/check_internal_links.py` on every push and PR.
