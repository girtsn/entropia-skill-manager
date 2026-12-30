# Entropia Skill Manager — community beta

A local-first tool for Entropia Universe skill scanning, portfolio quantification and chipping. Independent community project; not affiliated with MindArk.

## Quick start (Windows)

1. Install Node.js 22 or later from https://nodejs.org/.
2. Extract the release to a folder you own. Open a terminal there and run `npm install`.
3. Run `npm run setup-data` once to download and transform the pinned upstream skill and profession references locally (see data terms below).
4. Run `npm start` or double-click `start.bat`, then open http://127.0.0.1:3000.
5. Begin with **Start scanning skills**, or load synthetic example skills from Scanner settings. Your real inventory starts empty.

Linux/macOS: `npm install`, `npm run setup-data` and `npm start`; manually upload or paste screenshots. Automatic Print Screen capture is Windows-specific. Native Tesseract is preferred; otherwise Tesseract.js downloads its OCR assets on first use. Set `TESSERACT_PATH` to a local Tesseract executable if needed. No skill or market data is sent to an external service.

## Update and start on Windows

Close the running server with Ctrl+C, then double-click **update.bat** in your Git checkout. You can also type `update.bat` in Command Prompt from that folder. Git for Windows, Node.js 22 or later and npm must be on PATH.

The updater checks that the app port is free, runs `git pull --ff-only` on your current branch, installs dependencies, runs `npm test` and calls `start.bat` on success. It uses `npm install`. If any of the three generated catalogues is missing, it runs `npm run setup-data` to build the reference set before testing. An existing complete set is reused. Your local inventory in `runtime/` is left in place.

If a step fails, the window stays open so you can read the message. Fix the problem and run the updater again. Completed steps, including a successful pull, stay in place. The updater does not reset or stash your work. For a normal launch without updating, use **start.bat**. The updater needs a Git clone. An extracted ZIP can still use the quick start above.

## Features

- OCR skill and profession scanning, review of uncertain readings, duplicate detection and all-category total checks. On Windows, Print Screen triggers capture of the foreground game client only while a scan is active. Manual upload/paste and crop calibration are alternatives.
- Skill inventory: sortable values, attributes, profession estimates, CSV import/export, historical snapshots and comparisons. A snapshot of a scan includes only accepted rows from that session; incomplete scans are not complete portfolio histories.
- Portfolio quantification: modeled extractable whole points, gross TT, filled TT after 10% loss, category distribution, manual/imported market prices, estimated ESI cost and net PED. Missing prices remain unknown, not zero. No bundled price assumptions or automated market queries.
- Chipping tab: the full six-mode M4 web calculator, interactive marginal-rate chart and research data, plus the original advanced ESI selection and markup planner. Select a scanned skill to send its current points to the local calculator. Both server and browser import the same `src/skill-curve.mjs`.
- Research: formula, observation methods, caveats, comparison data and CSV/JSON downloads. See [conversion notes](research/CONVERSION.md).

Both Skills and Prof. standings show the same editable attribute values, scanned Health and estimated HP at the top. The detailed HP contribution breakdown remains on Prof. standings.

Attributes and recorded Health can be edited or rescanned but cannot be deleted individually. **Clear skills & attributes** on the Skills tab removes all working skills and attributes, including recorded Health, after confirmation, and resets skill scan verification and optimizer scenarios. Saved snapshots, prices and profession observations remain. Empty attribute cards are entry fields; missing attributes are highlighted in the health panel.

To remove saved profession observations independently of the skill inventory, use **Prof. standings → Clear scanned standings** and confirm. Calculated standings and historical skill snapshots remain. Finish any active scan first.

Profession scan status is separate from calculated coverage. Filter on **Not scanned** to locate missing observations. **Complete calculations only** refers exclusively to the formula and skill inputs. Health uses base 88 and exact historical percentage contributions where available, including Stamina 0.0925 HP per point, while retaining newer local community contributors. This corrects the former reciprocal Stamina interpretation; it remains an empirical formula. Compare with scanned Health and check missing contributors.

## Profession target optimizer (one or two targets)

Open **Profession optimizer**, choose a profession, and enter the absolute target standing. The default baseline is the complete calculated standing. If data are incomplete, explicitly choose a scanned standing or enter a manual one; this is a scenario, not a verified estimate. The current skill snapshot must still be known for any skill used in the plan. Reload saved skills and prices after changing them.

Select Health (HP) in either target slot for minimum-cost HP gains alone or jointly with a profession. HP rates are absolute HP gained per point; attributes cannot be purchased and remain fixed, but can be edited in what-if scenarios. The corrected calculated HP baseline requires complete known contributions; otherwise use scanned or manual HP. Scanned HP may omit fractional progress. Optionally select a second profession and its target. The two-dimensional allocation search minimizes joint purchase cost, using the union of contributing skills: each shared implant is purchased once and its skill gain contributes to both standings. The results show both achieved standings and overshoot, the per-skill gain for each profession, and savings versus separately optimized then merged purchase plans. Grid bounds and feasible fallback plans are reported; this is not an exact continuous global solution in every case.

Use **What-if skill values** to temporarily edit any saved skill or attribute, or edit the What-if points column in the target skills table. All affected profession calculations update and show the difference from the saved calculation. Scanned or manual baselines are adjusted by the hypothetical contribution delta. Unknown starting values cannot be inferred. Optimizer costs start from the hypothetical values and do not include the cost of reaching those values. Changes remain in browser memory and reset on reload; saved inventory and prices are not overwritten.

The optimizer uses the effective market price (manual override or selected market period/fallback) for each contributing skill. Edit prices for this scenario without changing saved prices. Exclude locked or unwanted skills and specify maximum points if needed. The default cap is 35,000 points; extending it is exploratory. Missing prices and unavailable skill inputs are never assumed free. Attributes are fixed. Eligibility is provisional: verify the skill can receive an implant.

For a skill with contribution weight w%, a gain of x points contributes w*x/10000 profession levels. Purchase cost is M4 TT between the initial and final points, multiplied by markup/100. These are **filled implants**: do not add ESI cost or a further 10% extraction loss. The dynamic programming search allocates gain across the skills, allowing non-convex costs. A relaxed grid yields a numerical lower bound on the continuous modeled optimum; the difference from the feasible plan is displayed. The bound only applies to the included skills, caps and entered prices, subject to numerical integration precision.

The shopping list gives desired total TT by skill, not actual auction lots; split into available implants, allow for rounding and price changes, verify unlocks, and rerun after each purchase. No game actions, account data uploads, or market queries are performed. The optimizer runs locally in the browser.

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
