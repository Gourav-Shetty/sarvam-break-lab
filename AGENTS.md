# AGENTS.md — ChaosVoice

> Workspace rules for Google Antigravity (and any coding agent). Read `HANDOFF.md` in the repo root first if it exists — it has the full state, file map, commands, gotchas and open tasks. This file is the short, always-on version.

## What this is

**ChaosVoice** — an autonomous red-teaming fuzzer + sub-millisecond deterministic preflight shield for **Sarvam's latest TTS model** (early access), plus the **Sarvam Ecosystem Pass** (Mayura, Prism, Bulbul v4 Flash baseline, Document AI, Dictate, Content Studio, Token Factory, Voice Agents / Samvaad, Indus Cowork). Built for the **Sarvam Year-End Hackathon 2026**, Beta Testers track. Deadline: 12 AM IST Dec 30, 2026.

- Live: https://gourav-shetty.github.io/sarvam-break-lab/
- Repo: https://github.com/Gourav-Shetty/sarvam-break-lab (branch `main`; repo name stays `sarvam-break-lab`, product is ChaosVoice)
- Local: `C:\Users\unusu\sarvam-year-end` (Windows, PowerShell, Node 24, ffmpeg, `gh` authenticated)
- Demo film project (separate folder): `C:\Users\unusu\chaosvoice-video`

## Non-negotiables

1. **Confidentiality.** Never reveal the early-access model ID (`TTS_MODEL` in `.env`) or the preview docs host (`PREVIEW_HOST` in `.env`) in any public file, commit, screenshot, video, post or export. Always call it **"Sarvam's latest TTS model"**. Never print `.env` values. Run `npm run check:secrets` before every push — it must print `clean`.
2. **Keep the repo name and live URL unchanged** (`sarvam-break-lab` / `https://gourav-shetty.github.io/sarvam-break-lab/`).
3. **Keep quality gates green:** `npm test` (207 tests), `npm run typecheck`, `npm run check:secrets`, `npm run web:build`.
4. **Respect the data flow:** scripts write `out/` (gitignored) → `npm run export:site` scrubs secrets + converts audio + writes `web/public/data/*.json` and `web/public/audio/**` → `npm run web:build` → commit + push `main` → GitHub Actions deploys Pages. Don't hand-edit `web/public/data/*.json` unless deliberately patching.
5. **Never commit** `.env`, `out/`, `HANDOFF.md` (local-only, gitignored), or any generated audio outside `web/public/audio/`.
6. **Healer rules** must pass `validateRule` (ReDoS guard), `checkGoldenSet` (10ms, warmed, best of two), must-change vs auto rules, valid-tag preservation, and a before/after TTS + Saaras proof that the break score dropped. Only append to `data/shield-auto-rules.json` when `after.score < before.score`; if the baseline already fixes it, record `rule: null, coveredBy: [...]`.
7. **Costly / slow commands** — run in the background or ask first: `npm run chaos` (~15 min in cloud, many API calls), `npm run baseline` (67 TTS calls), `npm run dubbing` (~₹38 per run, ~100s), `gh workflow run chaos.yml` (~15–20 min, API credits). `npm run multilingual`, `pdf:preflight`, `dictate:diff`, `critic` are cheap. `npm run voice-agent -- --sync-only` makes no simulations; `npm run voice-agent` starts one 6-case Samvaad run (simulated callers, no telephony) and `-- --run <id>` only re-collects an existing run.
8. **Don't invent results.** Every number on the site/README must come from a real run in `web/public/data/*.json` or `out/`. If you re-run something, update the numbers in `README.md`, `docs/social-posts.md`, `docs/submission-checklist.md` and `docs/demo-script.md` where they appear.

## Commands

```bash
npm test                 # vitest (207 tests)
npm run typecheck        # tsc --noEmit
npm run check:secrets    # secret scan (tracked files + full git history)
npm run export:site      # scrub + publish out/ → web/public (needs TTS_MODEL in .env)
npm run web:build        # vite build → web/dist
npm run dev              # local server: http://localhost:8787/sarvam-break-lab/
npm run web:dev          # vite dev: http://localhost:5173/sarvam-break-lab/
npm run chaos | immunize | multilingual | baseline | pdf:preflight | dictate:diff | critic | dubbing
npm run voice-agent      # Samvaad Tests API: sync + run the 6-case ChaosVoice Preflight Line suite → out/voice-agent/latest.json
npm run cowork -- bundle # Indus Cowork: build the 100-fact evidence pack → out/cowork/evidence.md (attach in Cowork)
npm run cowork           # verify the latest saved run in cowork/runs/ → out/cowork/latest.json (-- --run <dir>)
npm run report           # out/feedback-report.md from latest out/runs
gh run list --repo Gourav-Shetty/sarvam-break-lab --limit 3
```

## Where things live

- `runner/` — core TS: `shield-core.ts` (pure shield + built-in normalization + chunker + golden set), `shield.ts`, `chaos.ts` (breakScore, mutator, healer, triage), `sarvam.ts` (API client), `audio.ts`, `suite.ts`/`run.ts`/`oracles.ts`, `showcase.ts`, `multilingual.ts`, `pdf-preflight.ts`, `dictate.ts`, `critic.ts`, `dubbing.ts`, `voice-agent.ts`, `cowork.ts` (evidence pack, citation verifier, run builder), `scrub.ts`, `report.ts`, `types.ts`. `shield()` runs four built-in steps before the JSON rules (decode HTML entities, strip zero-width/bidi/control chars, strip code fences/inline backticks, keep Markdown link text) — they are recorded in `applied` but are NOT in `data/shield-rules.json`, so the rule count (15) and the Cowork evidence pack stay unchanged. Closing Devanagari tags are in the `devanagari-tags` map.
- `scripts/` — CLIs for every pipeline step (`run-chaos`, `immunize`, `multilingual`, `run-baseline`, `pdf-preflight`, `dictate-diff`, `critic`, `dubbing`, `voice-agent`, `cowork`, `export-site`, `run-suite`, `build-showcase`, `build-report`, `check-secrets`, `smoke`).
- `server/` — local Express API (`/api/shield`, `/api/immunize`, `/api/dictate`, `/api/metrics` (in-memory `/v1/audio/speech` proxy telemetry: counts, rules applied, shield ms p50/p95, last 8 requests — no prompt text), runs, review, showcase, report). `server/metrics.ts` holds `ProxyMetrics` + `percentile`.
- `web/src/` — `App.tsx` (hash routes: `#/`, `#/board`, `#/ecosystem`, `#/showcase`, `#/lab`, `#/method`; footer links to the 67 s film and GitHub), `pages/`, `components/`, `lib/` (`runtime.ts`: `hasLocalApi()` — ports 8787/5173 only), `styles.css`. Static deploy: the Chaos tab's Shield Playground runs `shield()` client-side and loads any of the 25 real breaks from `chaos.json` (the 5 pre-immunized ones show their proven before → after); `#/lab` shows the browser-playground link + local-run steps without probing `/api/health`; "Immunize live" is replaced by a note off-local; Method documents the `/v1/audio/speech` proxy; `web/index.html` carries OG/Twitter meta with `web/public/og.png`.
- `web/public/data/` — committed public JSON (`chaos`, `break-board`, `baseline`, `multilingual`, `pdf-preflight`, `dictate`, `dubbing`, `critic`, `voice-agent`, `cowork` once a run is saved, `showcase`, `shield-rules`, `shield-auto-rules`).
- `cowork/` — Cowork skill (`skill/SKILL.md`), task prompt (`task.md`) and saved runs (`runs/<date>/{brief.md,evidence.md,meta.json}`).
- `web/public/audio/` — committed MP3s (`chaos/`, `multilingual/`, `pdf-preflight/`, `dictate/`, `dubbing/`, `showcase.mp3`, `<caseId>.mp3`).
- `data/` — `shield-rules.json` (baseline), `shield-auto-rules.json` (auto, currently empty), `showcase-script.json`.
- `docs/` — `demo-script.md`, `social-posts.md`, `submission-checklist.md`, `voice-agent.md` (Samvaad agent prompt + suite + how to run), `cowork.md` (Indus Cowork skill, evidence pack, citation check, run record), `landscape.md` (how ChaosVoice compares with ~100 tools + its own scope limits), `assets/` (README screenshots + film stills), `superpowers/` (specs/plans).
- `assets/` — Document AI sample PDF/HTML, 29s dubbing source WAV.
- `out/` — gitignored artifacts (`cache/`, `chaos/`, `audio/`, `runs/`, `<feature>/latest.json`, `feedback-report.md`, `feedback-form-answers.md`, `verify/`).
- `.github/workflows/chaos.yml` (manual cloud runner) + `deploy.yml` (Pages deploy on push to `main`).

## Gotchas

- `out/chaos/latest.json` is absent locally → `export:site` skips chaos export and keeps the committed `chaos.json`. Running `npm run chaos` locally will overwrite live chaos data on the next export.
- `export:site` refuses to run without `TTS_MODEL` in `.env`.
- The local `out/` folder holds older runs for several features, so a full `export:site` can overwrite committed `web/public/data/*.json` and audio with stale data. After running it, `git status` and restore unrelated files (`git checkout -- web/public/...`) — keep only the feature you just regenerated.
- Voice Agents: agents are created only in the Samvaad dashboard; the API cannot create them. The eval runner lives at `https://apps.sarvam.ai/api/evals/v1/{org_id}/{workspace_id}/test-suites` with header `X-API-Key` from `VOICE_AGENTS_API_KEY`; it rate-limits bursts (client retries 429/5xx). The judge sometimes skips expected behaviours — they are recorded `not-graded`, never as passes. Latest run: 5/6 cases, 9 pass / 1 fail / 3 not graded (Hinglish reply gap).
- Cowork (Indus Cowork) is invite-only and dashboard-run — there is no public API, so the task is run by a human and the reply is saved verbatim as `cowork/runs/<date>/brief.md`. **Never hand-edit `brief.md`** (re-run Cowork if the contract is broken); `evidence.md` must hash to `meta.json.evidenceSha256` or `npm run cowork` refuses the run; citation mismatches are published as found. Latest run: `cowork/runs/2026-12-27/` — verdict `ship-with-caveats`, 6/6 claims backed, 28/28 claim figures backed, 0 mismatches, 0 uncited. The citation check (`backed` / `mismatch` / `uncited`) checks citations only — never call it "verified"; only numeric facts back number tokens, number words are not scanned, and digits inside identifier names (`mut-g2-27`, `fixes[mut-g2-27].after`, ISO dates) are stripped before scanning (plain numbers, grouped/decimal figures and `10-target`-style quantities are still scanned). Edit README/AGENTS with the editor, not PowerShell `Get-Content | Set-Content` (BOM/mojibake bug).
- TTS cache in `out/cache/` replays original latency; delete a cache file to force a fresh call.
- `tests/showcase.test.ts` can flake under heavy CPU load (ffmpeg); re-run when idle.
- `dictate:diff` synthesizes clips into `out/dictate/clips/` if Break Board audio is missing (CI path).
- `critic.ts` prefers fresh `out/chaos/latest.json` + `out/chaos/immunized.json` + `out/baseline/run.json`, else `web/public/data/chaos.json` + `baseline.json`.
- Site data fetches use `cache: "no-cache"`; GitHub Pages HTML is cached briefly — verify live with `?v=<timestamp>`.
- Demo film: use `npx hyperframes render build -o output/cut-v4.mp4 -q draft --workers 4` (`-q looks` fails on Windows). Copy new assets into `build/assets/` before rendering.
- README screenshots: 1440×900; hide `.topbar` for element screenshots (sticky header overlaps).

## Before claiming done

Run `npm test`, `npm run typecheck`, `npm run check:secrets`. If data changed: `npm run export:site` + commit `web/public/...`. If UI changed: `npm run web:build` + check the page at 1440×900 and 390×844. Push to `main`, wait for the deploy run to succeed, verify the live page with `?v=<timestamp>`. Never claim success without seeing the command output.
