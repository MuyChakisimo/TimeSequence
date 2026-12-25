# TimeSequence

Meeting timer (PWA). Runs a sequence of countdowns, one after another. Plain HTML, CSS and JavaScript; no build step.

## Where things are
| Folder | What it holds |
|---|---|
| `js/engine` | Timer and time planning (no screen code) |
| `js/features` | One file per feature |
| `js/import` | PDF reader and program parser |
| `js/export` | PDF writer and the meeting report |
| `js/data` | Saved sequences, reports and the meeting preset |
| `js/core` | Shared helpers and texts (`strings/es.js`, `strings/en.js`) |
| `styles/features` | Styles by area, linked in `index.html` |

## Add or remove a feature
Edit the list in `js/features/index.js`. Features receive `app` and talk to each other only through `app.bus`.

## Before publishing
1. Raise the version in `service-worker.js` and `js/version.js`.
2. If files were added or removed, update `FILES` in `service-worker.js`.
3. Run `node --test "tests/*.test.mjs"`.
