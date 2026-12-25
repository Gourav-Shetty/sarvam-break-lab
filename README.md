# ChaosVoice

**Break it, then heal it.** An autonomous red-teaming fuzzer and a sub-millisecond deterministic preflight shield for **Sarvam's latest TTS model** (early access), built for the **Sarvam Year-End Hackathon 2026** — Beta Testers track.

**Live:** https://gourav-shetty.github.io/sarvam-break-lab/ (the repo name stays `sarvam-break-lab`; the product is ChaosVoice)

## What it is

- **Offline fuzzer:** 8 seed traps → **Sarvam 105B** mutates the worst prompts into harder children over 3 generations → a judge built on **Saaras STT + ffmpeg audio metrics** scores every clip 0–100 (`S_break`: verdict, WER, tag leak, warnings, latency, leading-silence tax, stalls, clipping, duration drift).
- **Healer:** 105B proposes one safe JSON rule (`regex_replace`, `verbalize_inr`, `phonetic_map`, `strip_stray_angles`); it must pass a 10-sentence golden set, must-change (vs auto rules), valid-tag preservation, and a before/after TTS + Saaras proof that the break score dropped. Only then is it appended to `data/shield-auto-rules.json`.
- **Shield:** `shield(text)` applies baseline + auto rules deterministically in **under a millisecond**, then chunks the result to ≤500 characters at sentence boundaries — closing and reopening any open emotion tag across a split. No LLM in the hot path.
- **UI:** Chaos home with **Attack Tree**, **dual waveform diff** (unshielded vs shielded, leading silence shaded), **⚡ Immunize**, and a **Shield Playground** that runs entirely in the browser.
- **10 Indian languages:** Mayura translates one trap into Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia; the shield cleans it, the early-access model speaks it, Saaras transcribes it back — 10/10 work.
- **Prism triage:** Sarvam Prism (44ms decisions) classifies every node's severity (trivial → critical) and trap category.
- **Baseline comparison:** the same 67-case suite run against the public **Bulbul v4 Flash** — 38 PASS / 6 WARN / 23 FAIL vs the early-access model's 54 / 6 / 7; Flash is faster, the new model's tag handling is dramatically better.
- **Cloud runner:** `.github/workflows/chaos.yml` (`workflow_dispatch`) runs fuzzing + healing + multilingual + baseline + export on GitHub's Ubuntu runner and commits the cached data and clips; `deploy.yml` redeploys via `workflow_run`.
- **Kept from Break Lab:** Break Board (67-case suite + human verdicts + baseline comparison), Showcase ("The Last Train Home"), local Lab, Method.

## Latest run

- **Attack Tree:** 45 nodes across 4 generations (8 seeds → 23 → 5 → 9), **27 breaks** (score ≥ 35), max score **80**.
- **Immunized:** 4 pre-cached before/after pairs — 70 → 10, 70 → 30, 80 → 69, 70 → 50 — each with a compiled `auto-*` rule, verified audio and 60-bar waveform peaks.
- **Auto rules:** 4 compiled rules in `data/shield-auto-rules.json` (SSML `<break>`, `<laugh>…</laugh>`, `[/LAUGH]`, and a compound `<break>`/`<i>` rule).
- **Break Board:** 54 PASS / 6 WARN / 7 FAIL of 67 cases (see `web/public/data/break-board.json`).

## Repo layout

| Path | What it does |
| --- | --- |
| `runner/shield-core.ts` | Pure shield engine: rules, INR verbalizer, stray-angle stripper, tag-balanced 500-char chunker, ReDoS guard, golden set |
| `runner/shield.ts` | fs helpers: load/save/append rules; baseline + auto merge |
| `runner/chaos.ts` | `breakScore`, `mutateSeeds` (105B), `healFailure` (105B + verification), `runChaos` (3-gen loop), seeds |
| `runner/sarvam.ts` | Sarvam client: TTS, Saaras STT, 105B chat, Prism |
| `runner/audio.ts` | WAV parsing, RMS/clipping/silence, leading silence, stalls, peaks |
| `runner/oracles.ts`, `runner/run.ts` | Per-case verdicts and suite runner |
| `server/` | Local Express API: `/api/shield`, `/api/immunize`, runs, review, showcase, report |
| `web/` | Vite + React: Chaos, Break Board, Showcase, Lab, Method |
| `scripts/` | `run-chaos`, `immunize`, `export-site`, `run-suite`, `build-showcase`, `build-report`, `check-secrets`, `smoke` |
| `data/shield-rules.json` | Baseline deterministic rules |
| `data/shield-auto-rules.json` | Auto-compiled rules (starts empty; healer appends verified rules) |
| `.github/workflows/chaos.yml` | Cloud fuzz + immunize + export + commit |

## Setup

```bash
npm install
# copy .env.example to .env and fill in SARVAM_API_KEY, TTS_MODEL, PREVIEW_HOST
npm run smoke          # one test call to confirm access
npm run chaos          # run the 3-generation fuzzer (writes out/chaos/latest.json)
npm run immunize       # pre-immunize the top 5 distinct breaks (writes out/chaos/immunized.json)
npm run multilingual   # Mayura -> shield -> TTS -> Saaras across 10 Indian languages
npm run baseline       # run the same 67-case suite against public Bulbul v4 Flash
npm run export:site    # scrub + copy public data and clips into web/public
npm run web:build      # build the static site into web/dist
npm run dev            # local server on http://localhost:8787/sarvam-break-lab/
npm run web:dev        # Vite dev server on http://localhost:5173/sarvam-break-lab/
npm test               # vitest
npm run check:secrets
```

Or trigger the cloud runner: **Actions → ChaosVoice fuzz → Run workflow** (needs repo secrets `SARVAM_API_KEY`, `TTS_MODEL`, `PREVIEW_HOST`).

## Shield rules

| Type | What it does | Example |
| --- | --- | --- |
| `regex_replace` | Strips or rewrites leaked markup | `<break time="1s"/>` → `... ` |
| `verbalize_inr` | Reads ₹ / Rs. amounts in Indian numbering | `₹1,50,000/-` → `one lakh fifty thousand rupees` |
| `phonetic_map` | Plain-text respelling or tag mapping | `SQL` → `sequel`; `<खुश>` → `<happy>` |
| `strip_stray_angles` | Removes stray `<` `>` while keeping the 12 valid tags | `Hello < world` → `Hello world` |

Baseline rules live in `data/shield-rules.json`; auto-compiled rules in `data/shield-auto-rules.json`. The healer checks must-change against auto rules only, so baseline rules never starve it. `validateRule` rejects nested/stacked quantifiers (ReDoS guard), and the golden-set check rejects any candidate that changes clean text or takes ≥5 ms.

## Confidentiality

This repository intentionally does **not** name the early-access model or link to its preview docs. The model ID is injected from an untracked `.env` (`TTS_MODEL`) or GitHub Actions secrets; public posts, the site and the README refer to it only as **"Sarvam's latest TTS model."** `npm run check:secrets` scans tracked files and full git history for the model ID, preview host and API key before every push.

## Hackathon

- Event: Sarvam Year-End Hackathon, Dec 25–30, 2026 (online)
- Track: Beta Testers — early access to an unreleased model; push it to the limit, build creative apps or test harnesses, share hands-on feedback
- Built with: Sarvam's latest TTS model (early access), Saaras (STT judge), Sarvam 105B (mutator + healer), Sarvam Prism (triage + script-variant choice), Mayura / Sarvam Translate (10-language expansion), Bulbul v4 Flash (public baseline)
