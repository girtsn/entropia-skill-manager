# Changelog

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
