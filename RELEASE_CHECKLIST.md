# Public release checklist — v0.2.0-beta.2

This is the sanitized **source distribution**, not a copy of a running installation. Do not copy the development folder or private ZIP into a public repository.

## Validation

- 52 passing automated tests; zero failed; three opt-in synthetic OCR integration tests skipped. Tests ran with locally installed Node 22, Sharp 0.34.1 and native Tesseract. Fresh dependency installation was blocked by registry DNS in the development environment; an npm lockfile could not be generated. Browser handler behavior was tested using a DOM test double; Chromium navigation was blocked by environment policy, so the integrated page and Windows Print Screen capture still need live testing. The beta.2 capture protocol tests cover acknowledgement ordering, duplicate/orphan frames and failure handling, not the native keyboard hook or audible timing. The original standalone HTML had separate browser testing.
- Local reference setup was tested with source-shaped inputs derived from the previous locally installed catalogue, and the upstream blob metadata/format was verified. The actual live download path was not executed in this environment. The local offline alternative is documented in README.md.
- The current M4 benchmark is 63/66 prospective chip-in predictions and 65/90 extraction-preview predictions. No speculative reserve/deduction has been added.

## Publish

1. Test the archive in a fresh local folder: `npm install`, `npm run setup-data`, `npm test`, `npm start`. Check scanning, review, snapshot/history, calculator and valuation. Review the upstream data terms before acquiring the references.
2. Create a repository called `entropia-skill-manager`, initially private if further testing is planned. Use only the contents of the sanitized archive. Do not initialize the remote with a README or license if pushing the local tree.
3. If a local install has been used, run `git status --ignored` and `git ls-files` before pushing. Generated reference tables, personal state, exports, screenshots, environment files and node_modules must stay out of version control. The supplied .gitignore is a guardrail, not a substitute for checking staged contents.
4. Commit the clean source and (after a successful dependency installation) the npm lockfile. Run automated tests; verify GitHub CI. The initial workflow uses npm install until a reviewed lockfile is available.
5. Create tag `v0.2.0-beta.2` and a pre-release with the clean source ZIP. Never attach a ZIP of the active installation or generated reference files. Switch repository visibility to Public when satisfied.
6. Publish the separate forum announcement with the real repository and release URLs, and invite users to report reproducible bugs without uploading their full inventory or personal screenshots.

## Known limitations

Windows capture and WASM OCR fallback need testing. OCR may require review. The M4 model is empirical and above 35k is exploratory. The exact upstream game-data licensing notice is retained as a link and explained in THIRD-PARTY-NOTICES.md; generated catalogues are local-only. This app's original code is MIT; game content and external data are not relicensed.
