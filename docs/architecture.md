---
owns:
  - index.html
  - site.css
  - site.js
  - audio/**
  - showcase.js
  - .claude/test-manifest.json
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
| `index.html`, `showcase.css`, `showcase.js` | Six-project gallery with interactive previews and direct app links. |
| `site.css`, `site.js` | Shared masthead, theme toggle, menu dialog and footer. Each page includes its own navigation markup. |
| `work/` | Build notes with a jump link per project, launch links and source links. |
| `about/`, `skills/`, `contact/` | Background, technical experience and contact options. |
| `tools/freedom/` | Browser-only financial independence calculator (`freedom.js`). Switching monthly/yearly spending converts the display, not the underlying annual total. Only editing the spending input replaces that total, so toggling units never compounds rounding. |
| `workout/` | Liftlog planner and workout log. The gallery uses its plan generator in `workout/core.js`. Sticky workout tabs sit below the masthead. |
| `workout/legacy/` | Original 2023 team project with vendored Bootstrap and Font Awesome. |

The calculator and Liftlog show a JavaScript requirement and a link to the relevant build notes until their first successful render.

Separate repositories serve Nihongo Ears (`/nihongo/`), genki (`/genki/`), tane (`/tane/?demo=1#today` opens the sample library) and shiori (`/shiori/`). Check these links on the deployed domain.

## Gallery

Without JavaScript, each card links to the app and its build notes under `/work/#<project>`. JavaScript enables Grid and List. With modal dialog support, Preview replaces the notes link and puts both links inside the dialog. Liftlog keeps the fallback if its generator is unavailable.

Each opening clones a fresh HTML template. Fictional examples reset on reopening and never read or write app records. The Nihongo Ears preview plays three short public speech samples from [syoon291/nihongo](https://github.com/syoon291/nihongo), served on demand from `audio/`. The browser remembers theme and layout in local storage under `theme` and `portfolio.layout` when available.

## Same-Origin Security

The portfolio shares an origin with installed apps that store browser credentials. Never load remote scripts. Portfolio pages restrict scripts to same-origin files and inline code, load fonts locally and block objects through their CSP meta tags.

## Local Checks and Deployment

Serve the repository root over HTTP. See [the test manifest](../.claude/test-manifest.json) for server settings, routes and both fast checks. [Checks](../.github/workflows/checks.yml) runs the remote-script and internal-link checks on pull requests and pushes to `main`. GitHub Pages publishes `main` directly.

## Doc Index

| Document | Scope |
| --- | --- |
| [Architecture](architecture.md) | Routes, gallery behavior, security and deployment. |
| [DESIGN.md](DESIGN.md) | Visual system, assets and responsive layout. |
| [worklog/](worklog/) | Release entries by PR. |
