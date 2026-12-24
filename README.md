# Sarvam Break Lab

A stress-testing lab for **Sarvam's latest TTS model** (early access), built for the **Sarvam Year-End Hackathon 2026** — Beta Testers track.

**Live Break Board:** https://gourav-shetty.github.io/sarvam-break-lab/

## What it is

Two modes, one product:

1. **Break Lab** — a 67-case adversarial suite across six dimensions: the 12 emotion and sound tags, tag mechanics, 11 languages and scripts, limits and edge inputs, voices and settings. Every case is scored by automated oracles (API warnings, Saaras STT round-trip, audio metrics, latency), and every failure is shown with a playable clip, a transcript and the rule that fired.
2. **Showcase Studio** — *"The Last Train Home"*, a 54-second Hinglish suspense-comedy in twelve lines, performed by the early-access model with two voices and six tags. Each line was generated in two takes; the clean take was kept.

The latest run: **54 PASS / 6 WARN / 7 FAIL** of 67 cases. The public Break Board shows the failures; the detailed feedback report with request IDs goes privately to the Sarvam team.

## What's in the repo

| Path | What it does |
| --- | --- |
| `runner/` | Sarvam client (TTS, Saaras STT, 105B chat, Prism), 67-case suite, oracles, run orchestration, showcase pipeline, feedback report, scrub |
| `server/` | Local Express API: run the suite, review cases, export the report |
| `web/` | Vite + React frontend: Break Board, Showcase, Lab (local), Method |
| `scripts/` | CLI: smoke test, run suite, build showcase, build report, export site, secret check |
| `data/showcase-script.json` | Frozen Showcase script |
| `docs/superpowers/` | Design doc and implementation plan |

## Setup

```bash
npm install
# copy .env.example to .env and fill in SARVAM_API_KEY, TTS_MODEL, PREVIEW_HOST
npm run smoke        # one test call to confirm access
npm run run:suite    # run the 67-case suite (writes out/runs/*.json + clips)
npm run showcase     # build the audio drama (out/showcase/last-train-home.mp3)
npm run draft:showcase  # optional: 105B drafts 3 script variants, Prism picks the best (writes out/showcase/draft-script.json)
npm run report       # write out/feedback-report.md + .json
npm run export:site  # scrub + copy public data and clips into web/public
npm run web:build    # build the static site into web/dist
npm run dev          # local server on http://localhost:8787/sarvam-break-lab/ (serves web/dist + API)
npm run web:dev      # Vite dev server on http://localhost:5173/sarvam-break-lab/ (proxies /api)
npm test             # vitest
npm run check:secrets
```

## How the oracles work

| Rule | Trigger | Verdict |
| --- | --- | --- |
| `transport` | Expected 200 but error, or expected 400 but 200 | FAIL |
| `empty-audio` | HTTP 200 with no audio | FAIL |
| `warnings` | Non-empty `warnings` array from the API | WARN |
| `tag-leak` | Saaras transcript contains the tag word (prompts never contain it) | FAIL |
| `word-drop` | WER between tag-stripped input and transcript > 0.25 | FAIL (0.10–0.25 WARN) |
| `language-mismatch` | Detected language ≠ requested language on pure-language cases | FAIL |
| `duration` / `clipping` / `silence` | Audio shorter than 0.3s / > 0.1% clipped / > 60% silent | FAIL / FAIL / WARN |
| `latency` | TTS call > 30s | FAIL (> 10s WARN) |
| `tag-effect` | Shout RMS < 1.5× whisper RMS, or sad not slower than happy | WARN (heuristic) |
| `stt-unavailable` / `stt-skipped-long` / `audio-decode` | Oracle could not run | WARN |

Before WER is computed, contractions are expanded (`don't` → `do not`) and digits are mapped to number words (`3` → `three`) on both sides. WER is skipped for normalisation cases (dates, currency, URLs, emoji, repeated characters), romanised Hindi, Hinglish, Telugu, Punjabi and English with a Devanagari place name, where the transcript is expected to differ from the input text. STT is skipped for clips longer than 29s (Saaras REST limit is 30s). Automated verdicts are evidence, not proof; the Lab's review mode records human spot-checks beside them.

## Confidentiality

This repository intentionally does **not** name the early-access model or link to its preview docs. The model ID is injected from an untracked `.env` (`TTS_MODEL`); public posts, the site and the README refer to it only as **"Sarvam's latest TTS model."** `npm run check:secrets` scans tracked files and full git history for the model ID, preview host and API key before every push.

## Hackathon

- Event: Sarvam Year-End Hackathon, Dec 25–30, 2026 (online)
- Track: Beta Testers — early access to an unreleased model; push it to the limit, build creative apps or test harnesses, share hands-on feedback
- Built with: Sarvam's latest TTS model (early access), Saaras (STT oracle), Sarvam 105B (script drafting), Sarvam Prism (script-variant choice)
