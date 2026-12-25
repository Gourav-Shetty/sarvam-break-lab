---
trigger: model_decision
description: "Use when working on ChaosVoice data pipelines (chaos, immunize, multilingual, baseline, pdf:preflight, dictate:diff, critic, dubbing), the shield rules, the web UI, export:site, README/screenshots, the demo film, or the GitHub Pages deploy."
---

# ChaosVoice — deep context rule

Before changing anything in this repo, read **`HANDOFF.md`** in the repo root (local-only handoff: current state, full file map, commands, gotchas, open tasks). If it is missing, read `README.md` and `docs/submission-checklist.md`.

Quick orientation:

- **Product:** ChaosVoice — autonomous red-teaming fuzzer + sub-millisecond deterministic preflight shield for **Sarvam's latest TTS model** (early access) + the Sarvam Ecosystem Pass.
- **Live:** https://gourav-shetty.github.io/sarvam-break-lab/ · **Repo:** https://github.com/Gourav-Shetty/sarvam-break-lab (`main`).
- **Confidentiality:** never reveal the early-access model ID (`TTS_MODEL`) or preview docs host (`PREVIEW_HOST`); always say "Sarvam's latest TTS model"; run `npm run check:secrets` before pushing.
- **Data flow:** script → `out/` (gitignored) → `npm run export:site` → `web/public/data/*.json` + `web/public/audio/**` → `npm run web:build` → commit + push `main` → GitHub Actions deploy.
- **Quality gates:** `npm test` (144 tests), `npm run typecheck`, `npm run check:secrets`, `npm run web:build`.
- **Costly commands:** `npm run chaos`, `npm run baseline`, `npm run dubbing`, `gh workflow run chaos.yml` — run in the background or confirm with the human first.
- **Demo film:** separate folder `C:\Users\unusu\chaosvoice-video`; render with `npx hyperframes render build -o output/cut-v4.mp4 -q draft --workers 4`; copy new assets into `build/assets/` first.
