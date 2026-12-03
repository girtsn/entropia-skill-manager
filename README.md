# Entropia Skill Manager — community beta

A local-first tool for Entropia Universe skill scanning, portfolio quantification and chipping. Independent community project; not affiliated with MindArk.

## Quick start (Windows)

1. Install Node.js 22 or later from https://nodejs.org/.
2. Extract the release to a folder you own. Open a terminal there and run `npm install`.
3. Run `npm run setup-data` once to download and transform the pinned upstream skill and profession references locally (see data terms below).
4. Run `npm start` or double-click `start.bat`, then open http://127.0.0.1:3000.
5. Begin with **Start scanning skills**, or load synthetic example skills from Scanner settings. Your real inventory starts empty.

Linux/macOS: `npm install`, `npm run setup-data` and `npm start`; manually upload or paste screenshots. Automatic Print Screen capture is Windows-specific. Native Tesseract is preferred; otherwise Tesseract.js downloads its OCR assets on first use. Set `TESSERACT_PATH` to a local Tesseract executable if needed. No skill or market data is sent to an external service.

## Features

- OCR skill and profession scanning, review of uncertain readings, duplicate detection and all-category total checks. On Windows, Print Screen triggers capture of the foreground game client only while a scan is active. Manual upload/paste and crop calibration are alternatives.
- Skill inventory: sortable values, attributes, profession estimates, CSV import/export, historical snapshots and comparisons. A snapshot of a scan includes only accepted rows from that session; incomplete scans are not complete portfolio histories.
- Portfolio quantification: modeled extractable whole points, gross TT, filled TT after 10% loss, category distribution, manual/imported market prices, estimated ESI cost and net PED. Missing prices remain unknown, not zero. No bundled price assumptions or automated market queries.
- Chipping tab: the full six-mode M4 web calculator, interactive marginal-rate chart and research data, plus the original advanced ESI selection and markup planner. Select a scanned skill to send its current points to the local calculator. Both server and browser import the same `src/skill-curve.mjs`.
- Research: formula, observation methods, caveats, comparison data and CSV/JSON downloads. See [conversion notes](research/CONVERSION.md).

## Capture and data handling

On Windows, start scanning and wait for the listener to be ready. Press and release Print Screen once, then wait for the short capture tone before scrolling. The later OCR result tone is separate; OCR may still be reading while you capture subsequent pages. Repeated key-down events and releases within 200 ms are ignored. If the helper cannot copy the frame promptly (350 ms), it reports a missed capture instead of intentionally reading a later page. If Windows opens Snipping Tool on Print Screen, turn off that Windows keyboard accessibility shortcut or use manual screenshot upload. The listener does not suppress ordinary Windows keyboard behavior.

Keep ALL CATEGORIES and the table header visible when scanning. Review ambiguous names and decimal readings, scroll through all pages, verify the in-game total, and finish the scan. A matched checksum is not proof every row is correct. Capture geometry and OCR can fail with unusual UI scaling, occlusion or fullscreen mode. A manually entered skill can be used when OCR fails. No game memory access, gameplay automation or auction actions are included.

Your data stays in `runtime/state.json`. Back up this directory; never commit it. The server binds to loopback only. Do not expose the port to the internet. To migrate from v0.1.22, stop both versions, back up your old runtime, copy it into the new application and restart. Existing prices remain yours; a fresh installation starts without prices. See [PRIVACY.md](PRIVACY.md).

## Model and limitations

M4 is empirical, not an official formula. Current benchmark: 51/52 actual-implant previews, 12/14 generic 1250 PED previews and 65/90 extraction previews match exactly. Historical observations helped inform model development. Above 35k is exploratory. Verify all real transactions in the game. Minimum extraction eligibility and rounding are unresolved; portfolio value excludes fees unless supplied. Profession and health contributions are estimates, with incomplete weights and eligibility assumptions.

## Reference-data setup

The full skill/profession/health reference tables are not bundled. The explicit `npm run setup-data` command obtains two pinned GitHub blobs from EntropiaOrme and verifies their Git blob hashes before creating local files. Review upstream notices and the Entropia Nexus terms before downloading. Alternatively, download the original [skills.json](https://github.com/entropiaorme/entropiaorme/blob/main/app/src-tauri/entropia-orme/resources/snapshot/skills.json) and [professions.json](https://github.com/entropiaorme/entropiaorme/blob/main/app/src-tauri/entropia-orme/resources/snapshot/professions.json) into a separate directory and run `node scripts/setup-data.mjs --from /path/to/folder`. Existing private installations can copy only their existing `data/skills.json`, `data/professions.json`, and `data/health-rates.json` into the new local folder instead. These files are ignored by Git and must not be added to public releases. Local setup uses no account or personal data.

## Development

`npm test` runs Node's built-in test runner. `ESM_OCR_TEST=1` enables additional synthetic OCR tests. Original private screenshot fixtures and their associated tests are excluded. Windows live capture and the WASM fallback need community validation. See [CHANGELOG.md](CHANGELOG.md) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). This is a release candidate, not yet tested on Windows. The source archive deliberately excludes the separately permitted game-data snapshots.
