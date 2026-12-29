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
  - side-trips/**
  - .github/**
status: current
---

# Architecture

Static personal portfolio and tools hub hosted on GitHub Pages. Plain HTML, CSS, and JavaScript with no build step and no external JavaScript dependencies.

## Surfaces

| Path | Role |
| --- | --- |
| `index.html`, `showcase.css`, `showcase.js` | Seven-project gallery with interactive previews and direct app links. |
| `site.css`, `site.js` | Shared masthead, theme toggle, menu dialog and footer. Each page includes its own navigation markup. |
| `work/` | Build notes with a jump link per project, launch links and source links. |
| `about/`, `skills/`, `contact/` | Background, technical experience and contact options. |
| `tools/freedom/` | Browser-only financial independence calculator (`freedom.js`). Switching monthly/yearly spending converts the display, not the underlying annual total. Only editing the spending input replaces that total, so toggling units never compounds rounding. |
| `workout/` | Liftlog planner and workout log. The gallery uses its plan generator in `workout/core.js`. Sticky workout tabs sit below the masthead. |
| `side-trips/` | Installable day guides with local maps, photos and phrases. |
| `workout/legacy/` | Original 2023 team project with vendored Bootstrap and Font Awesome. |

The calculator and Liftlog show a JavaScript requirement and a link to the relevant build notes until their first successful render.

Separate repositories serve Nihongo Ears (`/nihongo/`), genki (`/genki/`), tane (`/tane/?demo=1#today` opens the sample library) and shiori (`/shiori/`). Check these links on the deployed domain.

## Keyboard Navigation

“Skip to content” targets the focusable main landmark (`#top`). Menu and Preview focus their opener before showing the dialog so the browser can return focus on close. Liftlog uses Left/Right, Home and End to select tabs and move focus.

In Freedom Calculator, Tab focuses the “Year by year” region. When the table overflows, unmodified Left and Right arrows scroll it horizontally by 48px per press. The table and region share the heading, and each column has a scoped header.

## Gallery

Without JavaScript, each card links to the app and its build notes under `/work/#<project>`. JavaScript enables Grid and List. With modal dialog support, Preview replaces the notes link and puts both links inside the dialog. Liftlog keeps the fallback if its generator is unavailable.

Each opening clones a fresh HTML template. Sample interactions reset on reopening and never read or write app records. The Nihongo Ears preview plays three short public speech samples from [syoon291/nihongo](https://github.com/syoon291/nihongo), served on demand from `audio/`. The browser remembers theme and layout in local storage under `theme` and `portfolio.layout` when available.

The Side Trips preview cycles through four Sapporo stops with a time, Japanese phrase and English translation at each stop. It starts at Odori Park.

## Side Trips

The six day guides cover Sapporo, Kobe, Chiang Mai and Cebu. No account is required. Use Add to Home Screen from Safari’s Share menu or Chrome’s Install app option on Android. Open the installed app online and wait for “Ready offline” before leaving. The installed app may have separate storage.

`side-trips/sw.js` operates under `/side-trips/` only. It caches the public files in `FILES`, checks for missing entries and can download them again. The cached [pocket guide](../side-trips/six-walks.pdf) is a static edition of the six original walks. Refresh it when the route order, maps, times or phrases change. Live lookups and private edits stay out of the cache. Activation removes only older Side Trips release caches.

A day link such as `/side-trips/#sapporo/1` shares only the city and day number. The seven QR images in `side-trips/qr/` point at the public app root and each day on GitHub Pages. Regenerate and scan them if the public address or day identifiers change. No QR service receives the link. Plans live in local storage under `sidetrips.local.1` on the shared portfolio origin. They do not sync automatically. Use **Backup & restore** to transfer edits or save them before clearing site data. Keep the plain-text JSON private. It includes pins, visits, dates, notes and saved accounts across all cities. Review the replacement before confirming a restore.

Writers compare the current plan with their last saved copy. Where supported, Web Locks serialize the comparison and write under `sidetrips.local.1`. A conflicting draft remains in its own tab for backup. Without locks, simultaneous writes can still race. If a reload interrupts an ordinary edit waiting for the lock, the app tries to save a one-use draft under `sidetrips.local.1.pending` in this tab's session storage. It retries only after validating the draft against an unchanged stored plan. Confirmed backup replacements and pin deletions never enter this queue. When stored text is unreadable, save the original text from **Backup & restore** before replacing it. A reviewed backup can replace only the same unreadable text that was present at startup. Undo restores the previous in-memory plans.

**Read accounts** sends requested public identifiers to the respective services without cookies or a referrer. Bluesky and mastodon.social return samples of public posts and direct replies. A direct YouTube video lookup returns only the title. For a channel, save its XML feed and import the file locally. Neither YouTube path reads comments. Temporary post samples stay out of backups.

## Liftlog Storage and Recovery

`workout/app.js` saves the plan, sessions, settings and unfinished workout together in local storage under `liftlog.v1`. Drafts preserve typed values across successful saves and lock the unit until Finish or Discard. Weights accept a decimal point or comma and up to two decimal places. Completed sets store kilograms, positive whole reps and nonnegative whole reps in reserve.

Finish requires reps on checked sets, advances the plan and clears the draft only after the write succeeds. If saving fails, a warning stays visible and the draft remains in the open tab for retry. A leave warning is active while a write is pending or a live edit remains unsaved.

If a reload interrupts a queued save, the page attempts to leave a one-use copy of its live state and prior snapshot in this tab's session storage. On startup Liftlog validates the edit and retries it only if the saved log is unchanged. It never replays an uncommitted erase, delete, import or Finish. Closing the tab, a blocked store or an abrupt browser stop can still lose unsaved edits.

Liftlog compares the stored text with its last snapshot before every write. Browsers with Web Locks also serialize writes under the exclusive `liftlog.v1` lock. Opening the log requests the lock only if immediately available, so a busy tab cannot stall the reader. Any edits still wait for an exclusive lock. A failed lock request never falls back to an unlocked write. Browsers without Web Locks retain the snapshot check alone, so simultaneous writes there can still race.

A tab can receive the lock before it sees another tab's localStorage update. On the locked save path, IndexedDB (`liftlog-revisions`, store `edits`) holds only a SHA-256 fingerprint of the saved text, never workout contents. Each writer checks the old fingerprint and reserves the new one in one transaction. The transaction must complete before the writer checks and replaces the localStorage text. A failed replacement attempts to restore the old fingerprint.

If the fingerprint and text disagree on startup, reload and check other tabs before choosing a copy or restoring a backup. The only automatic exception is a validated live edit from this tab whose base still matches the stored text and whose contents exactly match the reservation. If revision storage is unavailable, the log stays read-only and the original text can be downloaded when accessible. Wait for the saved session summary before closing the tab. Leaving earlier can preserve a draft instead of completing Finish.

JSON backups retain the complete v1 format and exclude drafts. Load and restore validate settings, plans, exercise IDs, session labels, dates and sets. Only local data may include a draft. Restore asks before replacing an existing workout log and applies the replacement only after saving it.

If storage access fails at launch, Liftlog offers Reload. If the stored text is readable but invalid, Download original preserves the raw text before a confirmed restore from a valid backup.

## Same-Origin Security

The portfolio shares an origin with installed apps that store browser credentials. Never load remote scripts. Portfolio pages restrict scripts to same-origin files and inline code, load fonts locally and block objects through their CSP meta tags.

## Local Checks and Deployment

Serve the repository root over HTTP with Python 3. Use Node 24 or later for tests. See [the test manifest](../.claude/test-manifest.json) for server settings, routes and five fast checks. [Checks](../.github/workflows/checks.yml) runs the remote-script, internal-link, navigation markup, Liftlog recovery and Side Trips tests on pull requests and pushes to `main`. GitHub Pages publishes `main` directly.

When adding offline assets, update `FILES` in `side-trips/sw.js`. After changing the worker or any cached file, run `node .github/scripts/side-trips/cache-version.cjs --write` before testing. Include the resulting worker version in the release.

## Doc Index

| Document | Scope |
| --- | --- |
| [Architecture](architecture.md) | Routes, gallery behavior, Side Trips offline access, Liftlog storage, security and deployment. |
| [DESIGN.md](DESIGN.md) | Visual system, assets and responsive layout. |
| [worklog/](worklog/) | Release entries by PR. |
