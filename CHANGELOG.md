# Changelog

## 0.2.0-beta.10 · 30 December 2026

- Added `update.bat` for one-click updates from a Windows Git checkout. It pulls with fast-forward only, installs dependencies, runs tests and launches the app on success.
- Check for a running server before updating and stop on failure with the error visible in CMD.
- Generate missing local reference catalogues before testing.

## 0.2.0-beta.9 — shared attribute summary

- Display the same compact, editable attribute summary, scanned Health and estimated HP at the top of Skills and Prof. standings. Both views use one working inventory and show missing-attribute warnings.
- Retain the detailed HP contribution breakdown on Prof. standings; avoid duplicate HP summary cards. Add UI regression coverage for edits and cleared values.

## 0.2.0-beta.8 — protect attributes and reset working inventory

- Remove attribute and recorded Health delete buttons; preserve manual edits and rescanning. Reject individual deletion of attributes in the API.
- Clear skills & attributes explicitly removes all working skills, attributes and recorded Health, resets skill scan verification and invalidates the optimizer inventory. Preserves snapshots, market prices and scanned professions. Show missing-attribute warning in the health panel.
- Add HTTP regression coverage for protected deletion, ordinary skill deletion and persistent full clearing.

## 0.2.0-beta.7 — corrected HP and health target optimization

- Primary HP uses exact historical contribution percentages including Stamina 0.0925 HP/point; retain newer local catalogue contributors. Show one corrected estimate against observed HP.
- Health (HP) is available in either optimizer target slot, alone or jointly with a profession. Convert HP rates into absolute gains, not profession weights; hold attributes fixed for purchases. What-if values update HP without modifying saved data.
- Add HP-only and shared profession/HP numerical tests; no runtime migration or reference-data download needed.

## 0.2.0-beta.6 — profession status and health comparison

- Separate profession calculation completeness from scanned, not scanned, review and inferred unachieved states; add independent scan-status filter and preserve expanded contribution tables during polling.
- Keep the community points-per-HP estimate and add a separate 50-contributor legacy percentage estimate, including the different Stamina convention. Display both against scanned HP and show individual contribution rates. Support the Make Textile/Make Textiles alias without double counting.
- Regression checks for independent scan status and both HP conventions. No runtime data migration.

## 0.2.0-beta.5 — clear scanned profession standings

- Add a confirmed clear action to Prof. standings, disabled during scanning. Removes saved observations, timestamp and verification without affecting skills, calculated standings, history, market values or reference data.
- Invalidate scanned baselines in the optimizer while preserving temporary skill scenarios.
- Extend HTTP regression coverage for clearing, restart persistence and active-scan rejection.

## 0.2.0-beta.4 — dual profession and what-if optimizer

- Optimize two target professions jointly with a shared skill purchase list, profession-specific contribution gains, achieved standings, overshoot, and a comparison with independent merged plans.
- Two-dimensional gain-grid search with continuous-model lower bound and feasible fallback; retains single-profession optimization.
- Temporary hypothetical values for any saved skill or attribute, affecting all known profession standings and the optimizer's starting points. Reset individual or all changes; never overwrite inventory.
- Ten new tests for shared skills, non-convex allocation, caps, bounds, unreachable targets and hypothetical profession calculations. No runtime format changes.

## 0.2.0-beta.3 — profession target optimizer

- New optimizer using current skill values, profession weights, M4 and effective market markups, with optional per-skill exclusions, caps and temporary prices.
- Global gain-grid dynamic programming accounts for non-convex skill cost; displays a feasible plan and continuous-model lower bound, including the cheapest feasible single-skill alternative.
- Incomplete baselines require explicit scanned/manual standing; missing prices are excluded and reported. Purchases, unlocking and actual auction lots remain manual.
- Reference setup preserves unknown upstream profession weights instead of rejecting the whole catalogue. Affected standings remain incomplete.
- Added seven algorithm regression tests and HTTP route checks. No change to saved data or the capture pipeline.

## 0.2.0-beta.2 — capture reliability

- Trigger automatic capture directly from Print Screen release instead of clipboard changes. Ignore key-down auto-repeat and near-duplicate releases.
- Acknowledge copied pixels before PNG encoding or OCR; use a distinct short capture tone and later OCR feedback.
- Keep audio worker warm and coalesce obsolete queued cues. Report stale captures instead of intentionally capturing a later page.
- Enforce one acknowledged frame per capture protocol transaction and prevent finishing during capture transfer.
- Windows hook and audio timing still require live testing. No model or runtime format changes.

## 0.2.0-beta.1 — community release candidate

- Integrated six-mode M4 calculator and research workspace with the original advanced ESI planner.
- Shared Node/browser M4 implementation via local module route.
- Scanned skill selection and category TT distribution.
- Removed original screenshot fixtures, private reference price seed and old development notes; retained numerical research and synthetic examples.
- Fresh installations have empty portfolios and prices. Existing runtime remains compatible.
- Added local-first documentation and CI configuration. Windows capture still requires live testing.
- Reference catalogues installed locally from pinned upstream blobs, excluded from repository and release archives.
