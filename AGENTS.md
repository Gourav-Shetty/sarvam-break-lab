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
3. **Keep quality gates green:** `npm test` (241 tests, 25 files), `npm run typecheck`, `npm run check:secrets`, `npm run web:build`.
4. **Respect the data flow:** scripts write `out/` (gitignored) → `npm run export:site` scrubs secrets + converts audio + writes `web/public/data/*.json` and `web/public/audio/**` → `npm run web:build` → commit + push `main` → GitHub Actions deploys Pages. Don't hand-edit `web/public/data/*.json` unless deliberately patching.
5. **Never commit** `.env`, `out/`, `HANDOFF.md` (local-only, gitignored), or any generated audio outside `web/public/audio/`.
6. **Healer rules** must pass `validateRule` (ReDoS guard), `checkGoldenSet` (10ms, warmed, best of two), must-change vs auto rules, valid-tag preservation, and a before/after TTS + Saaras proof that the break score dropped. Only append to `data/shield-auto-rules.json` when `after.score < before.score`; if the baseline already fixes it, record `rule: null, coveredBy: [...]`.
7. **Costly / slow commands** — run in the background or ask first: `npm run chaos` (~15 min in cloud, many API calls), `npm run baseline` (67 TTS calls), `npm run dubbing` (~₹38 per run, ~100s), `gh workflow run chaos.yml` (~15–20 min, API credits). `npm run multilingual`, `pdf:preflight`, `dictate:diff`, `critic` are cheap. `npm run voice-agent -- --sync-only` makes no simulations; `npm run voice-agent` starts one 12-case Samvaad run (simulated callers, no telephony) and `-- --run <id>` only re-collects an existing run.
8. **Don't invent results.** Every number on the site/README must come from a real run in `web/public/data/*.json` or `out/`. If you re-run something, update the numbers in `README.md`, `docs/social-posts.md`, `docs/submission-checklist.md` and `docs/demo-script.md` where they appear.

## Commands

```bash
npm test                 # vitest (241 tests)
npm run consumer:examples # regenerate the 9 curated app clips + web/public/data/consumer.json (real TTS, cached)
npm run build            # alias for web:build (Railway build command)
railway status           # must show Project: chaosvoice (NEVER touch tomato-live)
railway up -c -y         # deploy the current directory to the chaosvoice service
npm run typecheck        # tsc --noEmit
npm run check:secrets    # secret scan (tracked files + full git history)
npm run export:site      # scrub + publish out/ → web/public (needs TTS_MODEL in .env)
npm run web:build        # vite build → web/dist
npm run dev              # local server: http://localhost:8787/sarvam-break-lab/
npm run web:dev          # vite dev: http://localhost:5173/sarvam-break-lab/
npm run chaos | immunize | multilingual | baseline | pdf:preflight | dictate:diff | critic | dubbing
npm run voice-agent      # Samvaad Tests API: sync + run the 12-case ChaosVoice Preflight Line suite → out/voice-agent/latest.json
npm run cowork -- bundle # Indus Cowork: build the 112-fact evidence pack → out/cowork/evidence.md (attach in Cowork)
npm run cowork           # verify the latest saved run in cowork/runs/ → out/cowork/latest.json (-- --run <dir>)
npm run report           # out/feedback-report.md from latest out/runs
gh run list --repo Gourav-Shetty/sarvam-break-lab --limit 3
```

## Where things live

- `runner/` — core TS: `shield-core.ts` (pure shield + built-in normalization + chunker + golden set), `shield.ts`, `chaos.ts` (breakScore, mutator, healer, triage), `sarvam.ts` (API client), `audio.ts`, `suite.ts`/`run.ts`/`oracles.ts`, `showcase.ts`, `multilingual.ts`, `pdf-preflight.ts`, `dictate.ts`, `critic.ts`, `dubbing.ts`, `voice-agent.ts`, `cowork.ts` (evidence pack, citation verifier, run builder), `scrub.ts`, `report.ts`, `types.ts`. `shield()` runs four built-in steps before the JSON rules (decode HTML entities, strip zero-width/bidi/control chars, strip code fences/inline backticks, keep Markdown link text) — they are recorded in `applied` but are NOT in `data/shield-rules.json`, so the rule count (15) and the Cowork evidence pack stay unchanged. Closing Devanagari tags are in the `devanagari-tags` map.
- `scripts/` — CLIs for every pipeline step (`run-chaos`, `immunize`, `multilingual`, `run-baseline`, `pdf-preflight`, `dictate-diff`, `critic`, `dubbing`, `voice-agent`, `cowork`, `export-site`, `run-suite`, `build-showcase`, `build-report`, `check-secrets`, `smoke`).
- `server/` — Express API (local + Railway): `/api/read` (consumer: `shield(text)` → Sarvam TTS → JSON `{ audio: data URL, cleaned, fixes, applied, shieldMs, chunks, language, voice, cached }`; per-IP + global limiter, 1,200-char cap, cache), `/api/read/config`, `/api/metrics` (in-memory `/v1/audio/speech` proxy telemetry), `/v1/audio/speech`, `/api/shield`, `/api/immunize`, `/api/dictate`, runs, review, showcase, report; serves `web/dist` under `/sarvam-break-lab/`. `server/read.ts` = languages/voices, `ReadLimiter`, `ReadCache`, `readCacheKey`; `server/metrics.ts` = `ProxyMetrics` + `percentile`; `server/audio-concat.ts` = ffmpeg concat. CORS via `ALLOWED_ORIGINS` (default `*`), `trust proxy` on.
- `web/src/pages/Home.tsx` — consumer app at `#/`: `<HeroEditorial>` hero + light editorial sections below its 2px ink bottom border: `#demo` (mode chips Everyday / Story time / Students / Developers & script writers stored in `localStorage` `cv-mode`, textarea, 11 language chips, Listen → curated example static MP3 or `POST /api/read`, result player + "We fixed N things" + copy clean text, device-voice fallback), `#fixes`, `#modes`, languages wall, proof stats, footer. Hero = `web/src/components/HeroEditorial.tsx` + `web/src/hero.css` (every rule scoped under `.hero-editorial`, it is imported after `consumer.css`): full-width top instrument bar (wordmark, nav, live spec tag), 45/55 split, 4-cell run ledger read from `chaos.json`, and the Live Audio Diff console bound to 3 real pre-cached `immunized[]` pairs (`mut-g1-0`, `mut-g2-28`, `mut-g2-33`): specimen tabs, `[ RAW ]`/`[ SHIELDED ]` toggle (inline trap diff, annotations on desktop, tag strip under 640px, Saaras transcript + WER), one shared `<audio>` element across tabs/views, 60-bar waveform scrubber (pointer + keyboard), amber leading-silence overlay on RAW, and shield latency measured live in the browser (1 warm-up + 25 runs of `runShield` with `performance.now()`); missing data shows placeholders, never fake numbers. Copy rules for the hero: Swiss print-editorial, no glow/orbs/phone/mockup pills/gradient text, no em dashes in new copy. `web/src/lib/hero-data.ts` = pure specimen picker, diff/labels, ledger, readout; `web/src/lib/route.ts` = `routeFromHash` (keeps `#demo`, `#fixes`, `#modes` on Home, lab routes unchanged). `web/src/components/Logo.tsx` = soundwave-C mark + wordmark; `motion` (framer-motion) for section reveals/press/waveform; `web/src/consumer.css` = light sections scoped under `.cv-app`; `web/src/styles.css` = lab dark. `web/src/components/VoiceOrb.tsx` is no longer imported by Home. Lab pages stay dark at `#/chaos`, `#/board`, `#/ecosystem`, `#/showcase`, `#/lab`, `#/method` (linked as "For developers").
- `web/public/config.json` — `{ "apiBase": "https://chaosvoice-production.up.railway.app" }` so the GitHub Pages mirror calls the Railway API; on Railway itself same-origin works too. `web/public/data/consumer.json` + `web/public/audio/consumer/*.mp3` = 9 curated real clips (`npm run consumer:examples`). `web/public/manifest.webmanifest` + `icons/` = PWA.
- `web/src/` — `App.tsx` (hash routes: `#/` = consumer Home; lab routes `#/chaos`, `#/board`, `#/ecosystem`, `#/showcase`, `#/lab`, `#/method`; lab footer links to the app, the 67 s film and GitHub), `pages/`, `components/`, `lib/` (`runtime.ts`: `hasLocalApi()` — ports 8787/5173 only; `api.ts`: `loadApiBase()` reads `config.json`, `readText()`, `loadConsumerExamples()`; `modes.ts`: 4 modes + 11 languages; `route.ts`: `routeFromHash()`; `hero-data.ts`: hero specimens, diff/labels, ledger, readout), `styles.css` (lab, dark), `consumer.css` (app, light), `hero.css` (hero only, `.hero-editorial`). Lab: the Chaos tab's Shield Playground runs `shield()` client-side and loads any of the 25 real breaks from `chaos.json`; `#/lab` shows the browser-playground link + local-run steps without probing `/api/health`; "Immunize live" is replaced by a note off-local; Method documents the `/v1/audio/speech` proxy; `web/index.html` carries fonts, manifest, OG/Twitter meta with `web/public/og.png`.
- `web/public/data/` — committed public JSON (`chaos`, `break-board`, `baseline`, `multilingual`, `pdf-preflight`, `dictate`, `dubbing`, `critic`, `voice-agent`, `cowork` once a run is saved, `showcase`, `shield-rules`, `shield-auto-rules`).
- `cowork/` — Cowork skill (`skill/SKILL.md`), task prompt (`task.md`) and saved runs (`runs/<date>/{brief.md,evidence.md,meta.json}`).
- `web/public/audio/` — committed MP3s (`chaos/`, `multilingual/`, `pdf-preflight/`, `dictate/`, `dubbing/`, `showcase.mp3`, `<caseId>.mp3`).
- `data/` — `shield-rules.json` (baseline), `shield-auto-rules.json` (auto, currently empty), `showcase-script.json`.
- `docs/` — `demo-script.md`, `social-posts.md`, `submission-checklist.md`, `voice-agent.md` (Samvaad agent prompt + suite + how to run), `cowork.md` (Indus Cowork skill, evidence pack, citation check, run record), `landscape.md` (how ChaosVoice compares with ~100 tools + its own scope limits), `deploy-railway.md` (Railway project `chaosvoice`, env vars, redeploy, verify), `assets/` (README screenshots + film stills), `superpowers/` (specs/plans).
- `assets/` — Document AI sample PDF/HTML, 29s dubbing source WAV.
- `out/` — gitignored artifacts (`cache/`, `chaos/`, `audio/`, `runs/`, `<feature>/latest.json`, `feedback-report.md`, `feedback-form-answers.md`, `verify/`).
- `.github/workflows/chaos.yml` (manual cloud runner) + `deploy.yml` (Pages deploy on push to `main`).

## Gotchas

- `out/chaos/latest.json` is absent locally → `export:site` skips chaos export and keeps the committed `chaos.json`. Running `npm run chaos` locally will overwrite live chaos data on the next export.
- `export:site` refuses to run without `TTS_MODEL` in `.env`.
- The local `out/` folder holds older runs for several features, so a full `export:site` can overwrite committed `web/public/data/*.json` and audio with stale data. After running it, `git status` and restore unrelated files (`git checkout -- web/public/...`) — keep only the feature you just regenerated.
- Voice Agents: agents are created only in the Samvaad dashboard; the API cannot create them. The eval runner lives at `https://apps.sarvam.ai/api/evals/v1/{org_id}/{workspace_id}/test-suites` with header `X-API-Key` from `VOICE_AGENTS_API_KEY`; it rate-limits bursts (client retries 429/5xx). The judge sometimes skips expected behaviours — they are recorded `not-graded`, never as passes. Latest run (2026-12-27, agent v2, run `01MAVGKQ60Z1WH3N9S1K7PR9QH`): 12 cases, 8 pass / 4 fail; 15 behaviours passed, 6 failed, 5 not graded. Gaps left in on purpose: Hinglish replies (two cases), rupee verbalization, Hinglish markup preflight, 500-char chunking. Changing `web/public/data/voice-agent.json` changes the Cowork evidence pack — re-run Cowork after exporting a new voice-agent run.
- Cowork (Indus Cowork) is invite-only and dashboard-run — there is no public API, so the task is run by a human and the reply is saved verbatim as `cowork/runs/<date>/brief.md`. **Never hand-edit `brief.md`** (re-run Cowork if the contract is broken); `evidence.md` must hash to `meta.json.evidenceSha256` or `npm run cowork` refuses the run; citation mismatches are published as found. Latest run: `cowork/runs/2026-12-27b/` (112-fact pack, sha256 `fa64a890…`) — verdict `ship-with-caveats`, 6/6 claims backed, 23/23 claim figures backed, 0 mismatches, 0 uncited. The citation check (`backed` / `mismatch` / `uncited`) checks citations only — never call it "verified"; only numeric facts back number tokens, number words are not scanned, and digits inside identifier names (`mut-g2-27`, `fixes[mut-g2-27].after`, ISO dates) and letter-digit names (`v4`, `MP3`, `gpt4o`) are stripped before scanning (plain numbers, grouped/decimal figures and `10-target`-style quantities are still scanned). Changing `web/public/data/voice-agent.json` or the shield rule count changes the evidence pack — re-run Cowork after exporting new data. Edit README/AGENTS with the editor, not PowerShell `Get-Content | Set-Content` (BOM/mojibake bug).
- TTS cache in `out/cache/` replays original latency; delete a cache file to force a fresh call.
- `tests/showcase.test.ts` can flake under heavy CPU load (ffmpeg); re-run when idle.
- `dictate:diff` synthesizes clips into `out/dictate/clips/` if Break Board audio is missing (CI path).
- `critic.ts` prefers fresh `out/chaos/latest.json` + `out/chaos/immunized.json` + `out/baseline/run.json`, else `web/public/data/chaos.json` + `baseline.json`.
- Site data fetches use `cache: "no-cache"`; GitHub Pages HTML is cached briefly — verify live with `?v=<timestamp>`.
- Demo film: use `npx hyperframes render build -o output/cut-v4.mp4 -q draft --workers 4` (`-q looks` fails on Windows). Copy new assets into `build/assets/` before rendering.
- README screenshots: 1440×900; hide `.topbar` for element screenshots (sticky header overlaps).

## Before claiming done

Run `npm test`, `npm run typecheck`, `npm run check:secrets`. If data changed: `npm run export:site` + commit `web/public/...`. If UI changed: `npm run web:build` + check the page at 1440×900 and 390×844. Push to `main`, wait for the deploy run to succeed, verify the live page with `?v=<timestamp>`. Never claim success without seeing the command output.
