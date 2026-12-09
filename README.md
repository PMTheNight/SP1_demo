# AU SmartBike

A reorganized vanilla HTML, CSS and JavaScript frontend based on the supplied Senior PJ1 files.

## Run locally

Requirements: Python 3; Node.js for syntax checks. No npm dependencies need installation.

From this folder, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. Use a local server rather than double-clicking HTML because JavaScript uses ES modules. Alternatively, `npm start` runs the same command.

## Project structure

- `index.html`: login preview and entry links.
- `pages/`: rider home, profile, settings, sample history, scan, rental, wallet and help.
- `pages/admin/overview.html`, `bike-fleet.html`, `stations.html`, `rentals.html`, `transfers.html`: separate admin pages. `dashboard.html` forwards old entry links to Overview.
- `css/tokens.css`: rider colors and theme variables.
- `css/base.css`: reset and element defaults.
- `css/components.css`: shared rider layout, navigation, cards and buttons.
- `css/pages/`: rider page-specific styles.
- `css/admin/shared.css`: reusable admin layout, colors and components.
- `css/admin/overview.css`, `bike-fleet.css`, `stations.css`, `rentals.css`, `transfers.css`: styles owned by each admin page.
- `js/shared/`: theme, translations, localization, navigation and shared initialization.
- `js/services/storage.js`: preference storage with an in-memory fallback when browser storage is unavailable.
- `js/pages/`: page entry modules. `common.js` initializes pages with no separate behavior.
- `scripts/check.py`: local reference, anchor, duplicate-ID, module-import and JavaScript syntax checks.

Every rider page loads tokens, base, components, then its page stylesheet. Each page loads one module entry. Shared initialization runs once per page. Navigation is generated from one shared definition.

## Working features

- Original login password visibility toggle and frontend-only submission message.
- Profile nickname, avatar initials, settings and saved theme preferences.
- Existing English, Thai and Myanmar translation dictionary with English fallback.
- Consistent rider navigation, help and wallet placeholder destinations.
- Validated manual bike-number entry leading to rental preview; no availability lookup is implied.
- Admin section navigation for overview, fleet, stations, rentals and transfers.

## Remaining product work

This is a frontend prototype, not a production rental system. Authentication, account creation/recovery, camera QR recognition, bike availability, pricing, unlocking, live ride records, wallet payments and admin mutations require implementation and backend contracts. Their controls or pages explicitly indicate preview status. Sample history and admin metrics are not live data. Newly added preview copy is English; extend the dictionaries before claiming full localization. Existing Myanmar translations also need fluent-language review.

No password is stored or sent. Sign out returns to the login preview; there is no authenticated session to invalidate. When adding a backend, implement real session handling and server-side authorization.

## Three-person workflow

Suggested ownership:

| Member | Feature files |
| --- | --- |
| 1 | Login, profile, settings |
| 2 | Home, scan, rental, history |
| 3 | Admin, wallet and backend integration coordination |

Assign one reviewer for shared files. Each member owns the HTML, CSS and JavaScript of their features. Work on small feature branches, pull current changes before starting, and review shared-file changes before merging. Do not exchange complete project folders as the ongoing merge process.

Use page-scoped selectors for new styles. Keep shared colors in tokens. Keep storage access in the storage service. Add API services under `js/services/` once endpoints and response formats are agreed; do not duplicate fetch logic across pages. Do not store user identity in translation strings when real profile data becomes available.

Before merging:

```sh
python3 scripts/check.py
```

Then open affected pages, verify their main interactions, check phone and desktop widths, and inspect the browser console. Shared changes require checking all affected pages. Review language and dark-mode behavior when changing visible content.

## Migration notes

Original files remain in Senior PJ1. This clean project excludes old-js, old_css, archived ZIPs and unrelated spreadsheets. The old `pages/index.html` dashboard is now split under `pages/admin/`; root `index.html` remains the login entry. Broken links to wallet and rider home now have destinations. The missing rental stylesheet was supplied. The combined script was split into modules and its syntax error removed. Malformed history CSS selectors were corrected. Rider navigation and settings use local text symbols instead of a CDN icon runtime; dashboard SVG icons remain intact. The dashboard still uses Google Fonts with local fallbacks.

## Verification performed

All 10 HTML pages passed local link/anchor, duplicate-ID and module checks, and all JavaScript files passed Node syntax validation. Browser checks confirmed nickname persistence, dark-theme persistence, manual bike entry to rental preview, and admin section routing. No browser console errors were observed during those flows. Complete cross-browser, mobile and backend integration testing remains necessary before release.

## Separate admin pages

Admin sidebar links open independent HTML documents; no hash router or dashboard.js is required. Each document contains only its own screen and loads shared.css followed by its matching page stylesheet. Edit shared admin components in shared.css, and feature-specific styles in the matching page file. Fleet table styling has its own file even though most fleet components are reused elsewhere. Shared header/sidebar markup is repeated in the five static documents; keep links consistent when changing it. No backend operations were added.
