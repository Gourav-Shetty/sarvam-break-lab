# Sarvam Break Lab — Design

**Date:** 2026-12-25
**Event:** Sarvam Year-End Hackathon (Dec 25–30, 2026) — Track 9: Beta Testers
**Status:** Approved (2026-12-25) — implementation not started

## 1. Intent and why

We have early access to **Sarvam's latest TTS model** (an unreleased expressive text-to-speech model, referred to publicly only by that phrase). The Beta Testers track asks participants to *"push them to the limit, build creative apps or wild test harnesses, and share hands-on product feedback with the Sarvam team."*

We are building **Sarvam Break Lab**: a stress-testing lab that finds where the model breaks, proves each finding with a playable clip and an automated verdict, publishes the evidence on a public **Break Board**, and exports a structured feedback report for Sarvam. A second mode, **Showcase Studio**, uses the recipes that survived the lab to produce one polished 60-second audio drama.

Why this shape:
- It is the most literal fit to the track brief ("wild test harnesses" + "product feedback").
- It produces new findings every day, which feeds the leaderboard's update/share/streak points.
- It is hard to copy: most participants will build resolution-track apps, not a red-team lab for an unreleased model.
- The lab alone is a complete submission, so the Showcase is upside, not risk.

## 2. Goals

- Run a ~60-case adversarial suite against the early-access TTS model across six dimensions and record every result.
- Apply automated oracles (warnings, tag leakage, word drop, language mismatch, audio sanity, latency) and produce per-dimension scores plus a ranked "worst offenders" list.
- Let a human spot-check subjective verdicts (e.g. "is the whisper actually whispery") on a shortlist.
- Publish a static **Break Board** on GitHub Pages with playable clips, transcripts and verdicts.
- Export a private, structured feedback report (Markdown + JSON) for the Sarvam team and the +10 feedback form.
- Produce one 60-second audio drama in **Showcase Studio** from lab-validated recipes, with captions and a Director's Log.
- Use at least three Sarvam products in code: the early-access TTS model, Saaras (STT oracle), Sarvam 105B (script writing), Sarvam Prism (casting / script choice).

## 3. Non-goals

- No live real-time voice agent (the early-access model is slow and recorded-content oriented; no WebSocket).
- No multi-user auth, accounts, or database.
- No public endpoint that runs live API calls (the API key never leaves the local machine).
- No fine-tuning, no voice cloning, no dubbing.
- No mobile app.

## 4. Anti-goals (failure even if it works)

- Leaking the model's name or preview docs link in any public artifact (repo, README, UI, video, social post).
- Presenting a false positive as a model failure (every failure must show the clip, the transcript and the rule that fired).
- Burning credits on redundant calls (cache by hash; cap takes).
- Over-scoping the Showcase and missing the deadline.

## 5. Constraints

- **Confidentiality:** the model ID lives only in an untracked `.env` (`TTS_MODEL`); public name is "Sarvam's latest TTS model". No preview URL in tracked files. UI never displays the model ID. Public exports are scrubbed.
- **Model contract:** REST `POST /text-to-speech` only; 500 characters per request including tags; 12 tags only (`<happy> <sad> <angry> <fear> <confused> <lust> <whisper> <shout>`, `[LAUGH] [CRY] [SIGH] [COUGH]`); `speaker` required; 90s client timeout; 150 req/min PAYG; 39 Dec-2026 voices are Flash-only and return 400 on Pro.
- **Deadline:** 12 AM IST on Dec 30, 2026 (Dec 29 is the last full day).
- **Credits:** 1,100 total (1,000 hackathon + 100 signup). Pro's per-character price is not published; log characters and check balance after the first batch.
- **Public repo:** required for the 30 product points; must be public from day 1 with daily commits.
- **Environment:** Windows, Node 24, npm 11, ffmpeg 8.1, Python 3.11, `gh` logged in as Gourav-Shetty, no Vercel CLI.

## 6. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | **The Breaker** — red-team lab + Break Board only | Purest fit to the brief, unique; demo is a dashboard, less emotional | Rejected alone |
| B | **Expression Director** — creative audio-drama app only | Delightful demo, pivots to Read More Books; "breaking it" is a byproduct | Rejected alone |
| C | **Break Lab + Showcase Studio** — lab first, showcase from surviving recipes | Covers both halves of the brief; bigger scope, timeboxed | **Chosen** |

## 7. Decisions made with the human partner

- **Shape:** C, Break-Lab-first. Days 1–2 lab + board; days 3–4 Showcase; day 5 polish + video.
- **Oracles:** automated first (warnings, Saaras STT round-trip, audio metrics, latency); human listens to a shortlist for subjective calls.
- **Visibility:** public static Break Board; detailed feedback report private to Sarvam.
- **Suite scope:** breadth-first ~60 cases across six dimensions, one take each, 2 extra takes only on weak tags.
- **Showcase scene:** "The Last Train Home" — Hinglish suspense-comedy, 2 voices, tags `<fear> <whisper> <happy> [LAUGH] [SIGH] <shout>`.
- **Repo:** `sarvam-break-lab`, public under `Gourav-Shetty`.
- **Hosting:** GitHub Pages static board + local runner; no API key in the cloud.

### 7.1 Builder calls (settled after reviewer check)

- **Clean history before publishing:** `scripts/smoke.ts` currently contains the model ID literal in a type cast. It will be removed (env-driven, no literal), then local git history will be rewritten (fresh orphan commit) before the first push so no commit contains the model ID. A `scripts/check-secrets.ts` gate scans tracked files and full history for the model ID and preview URL and fails if found.
- **Human spot-check workflow:** shortlist = all 12 tag-adherence cases + every WARN/FAIL (deduped, capped at 24). A "Review" mode in the local Lab UI plays the clip, shows intended tag, transcript and auto verdict, with Confirmed / Not confirmed / Skip. Stored in the run JSON as `humanVerdict` + `reviewedAt`; shown on the public board as a badge; no request_ids.
- **Showcase is public:** the static site includes the audio drama, captions, cast, tags and a **redacted** Director's Log (no request_ids). The private report keeps request_ids.
- **Showcase script is frozen:** the chosen script is committed as `data/showcase-script.json`; `POST /api/showcase` reuses it and hits the TTS hash cache. `?regenerate=1` re-drafts with 105B/Prism.
- **WARN counting:** headline pass rate = PASS / total. WARN is reported separately (pass / warn / fail counts per dimension). Worst offenders = FAILs first; WARNs appear in a separate "Warnings" section.
- **Feedback report is standalone:** Markdown + JSON with a paste-ready summary block aligned to the form's visible page-1 fields (Full Name, Email, Team Name, Hackathon Name, Project Name, Project Description / GitHub or Demo URL), then: what we tested, what broke (repro + request_id + warnings), tag reliability table, latency, what we'd fix first, what delighted us. The Tally form is 4 pages and only page 1 is publicly readable, so the report must stand alone for any free-text fields.

## 8. Architecture

```
sarvam-year-end/                (repo: sarvam-break-lab)
├─ .env                         untracked: SARVAM_API_KEY, TTS_MODEL, PORT
├─ server/
│  ├─ index.ts                  Express app + API routes
│  └─ routes.ts
├─ runner/
│  ├─ sarvam.ts                 TTS / STT / 105B / Prism wrappers + call log
│  ├─ suite.ts                  ~60 typed test cases
│  ├─ oracles.ts                pass/fail rules
│  ├─ audio.ts                  WAV parse, RMS, clipping, silence, duration
│  ├─ run.ts                    run orchestration, retries, aggregation
│  ├─ showcase.ts               script → takes → select → stitch
│  └─ report.ts                 feedback report (md + json)
├─ scripts/
│  ├─ smoke.ts                  (exists) one-call access check
│  ├─ run-suite.ts              CLI: run the suite headless
│  ├─ export-site.ts            copy latest run + clips into web/public
│  └─ build-report.ts           CLI: write out/feedback-report.md
├─ web/                         Vite + React + TypeScript
│  ├─ src/pages/Board.tsx       Break Board
│  ├─ src/pages/Lab.tsx         run controls + live progress (local only)
│  ├─ src/pages/Showcase.tsx    audio drama player + captions + Director's Log
│  └─ src/pages/Method.tsx      oracle rules + limitations
├─ data/showcase-script.json    frozen Showcase script (committed)
├─ web/public/data/             committed public export (scrubbed)
├─ web/public/audio/            committed public clips (mp3)
├─ docs/superpowers/specs/      this document
└─ out/                         untracked: clips, calls.jsonl, private report
```

### 8.1 Runner

- `sarvam.ts` exposes `tts()`, `stt()`, `chat()`, `prism()`. Every call appends a line to `out/calls.jsonl`: `{ts, kind, case_id, take, request_id, warnings, latency_ms, chars, voice, language, tag, status}`. It never logs the model ID or API key.
- `run.ts` runs cases sequentially with concurrency 2, retries 429/503/504 up to 3 times honoring `Retry-After`, and caches by `sha256(text|voice|language|settings)` so a repeated case never re-bills.
- A run writes `out/runs/<runId>.json` with every case result and aggregate stats.

### 8.2 Test suite (~60 cases, six dimensions)

1. **Tag adherence (12):** one case per tag with a sentence written to fit it and a suitable voice. Prompts never contain the tag word itself.
2. **Tag mechanics (~10):** fade across sentences; closing tag `</sad>`; two emotions in one request; invalid tag `[YAWN]`; closed sound tag `[/LAUGH]`; SSML; Markdown; tags-only text (expect 400); tag in Devanagari; uppercase `<HAPPY>`.
3. **Languages & scripts (~10):** Hindi native vs romanised; Hinglish; Bengali; Tamil; Telugu; Gujarati; Kannada; Marathi; Punjabi; Odia (`od-IN` with a Pro voice); English with a Devanagari place name.
4. **Limits & edge inputs (~10):** 499 / 500 / 501 chars; empty; whitespace; single word; punctuation only; `3/11` vs `3 November`; currency; URL; emoji; ALL CAPS; repeated characters; newlines.
5. **Voices (~8):** whisper-capable vs news voice with `<whisper>`; omitted speaker on Hindi text; Flash-only voice (expect 400); voice/language mismatch; kids voice with `<angry>`; suspense voice with `[LAUGH]`; uppercase speaker ID.
6. **Settings (~8):** pace 0.5 / 2.0; pitch ±0.5; loudness 0.1 / 2.5; sample rate 8000 / 48000; codec mp3 / opus (non-default rate).

Each case: `{id, dimension, title, text, language_code, speaker, settings?, expect: {status?, tagLeak?, ...}, notes}`.

### 8.3 Oracles

| Rule | Trigger | Verdict |
|---|---|---|
| Transport | Expected 200 but error, or expected 400 but 200 | FAIL |
| Warnings | Non-empty `warnings` array | WARN |
| Tag leak | STT transcript contains the tag word (Latin or transliterated), prompts never contain it | FAIL |
| Word drop | Word error rate between tag-stripped input and transcript > 0.25 | FAIL (0.10–0.25 WARN) |
| Language mismatch | Saaras detected language ≠ requested base language on pure-language cases | FAIL |
| Audio sanity | Duration < 0.3s for non-empty text; clipping > 0.1% samples at peak; silence > 60% | FAIL / WARN |
| Latency | > 30s or timeout FAIL; > 10s WARN | FAIL / WARN |
| Tag effect proxy | `<shout>` RMS < 1.5× `<whisper>` RMS; `<sad>` not slower than `<happy>` | WARN (heuristic) |
| Human spot-check | User marks shortlist cases confirmed / not confirmed | Shown beside auto verdict |

Every failure shows the clip, the transcript and the rule that fired. Automated verdicts are labelled "auto"; human verdicts are labelled separately.

### 8.4 Break Board (public, static)

- Header: "Sarvam's latest TTS model — Break Board", run date, total cases, and pass / warn / fail counts (headline pass rate = PASS / total).
- Dimension cards: pass / warn / fail per dimension.
- Latency strip: p50 / p95 / max.
- Worst offenders: ranked FAIL cases with tag, voice, language, rule fired, transcript, a playable clip, and the human spot-check badge where present. WARN cases appear in a separate "Warnings" section.
- Filters: dimension, verdict.
- Method page: oracle rules, thresholds, limitations ("STT can mishear; auto verdicts are evidence, not proof").
- No run controls in the static build; a banner says "Runner is local; this page shows the latest exported run."

### 8.5 Showcase Studio

- Scene: **"The Last Train Home"** — Hinglish suspense-comedy, 2 voices, 6 tags.
- Pipeline: script lines (105B drafts 3 variants; Prism picks the variant that best fits the brief) → split ≤500 chars → 2–3 takes per line → auto-reject takes with warnings or tag leaks → human picks among clean takes (default first clean take) → ffmpeg concat with short gaps → `out/showcase/last-train-home.mp3` + captions JSON.
- The chosen script is frozen in `data/showcase-script.json`; rebuilds reuse it and hit the TTS hash cache. `?regenerate=1` re-drafts.
- Prism's role is text-based: script-variant choice and voice casting from a shortlist. It does not "listen" to audio.
- Director's Log: per line — voice, tag, takes generated, warnings, chosen take, reason. Public version is redacted (no request_ids); the private report keeps request_ids.
- The public static site includes the Showcase page (audio player, captions, cast, tags, redacted Director's Log).

### 8.6 Feedback report (private)

`out/feedback-report.md` + `.json`: a paste-ready summary block aligned to the feedback form's visible page-1 fields (Full Name, Email, Team Name, Hackathon Name, Project Name, Project Description / GitHub or Demo URL), then run metadata (date, suite version, counts), per-dimension findings, top failures with request_ids and warnings, tag reliability table, latency stats, "what we'd fix first", and "what delighted us". The Tally form is 4 pages and only page 1 is publicly readable, so the report stands alone for any free-text fields. A redacted summary (no request_ids) may be published on the Method page.

### 8.7 API (local only)

- `GET /api/health` — key present, model configured (boolean), no secrets.
- `POST /api/runs` — start a run; `GET /api/runs/:id` — status + results.
- `GET /api/audio/:clipId` — serve a clip from `out/`.
- `POST /api/showcase` — build the showcase scene.
- `POST /api/export/report` — write the feedback report.

## 9. Confidentiality checklist

- `TTS_MODEL` only in `.env`; `.env` gitignored.
- No model ID or preview URL in tracked files, README, UI copy, captions, demo video overlays, or social posts.
- Before the first push: remove the model ID literal from `scripts/smoke.ts` and rewrite local git history (fresh orphan commit) so no commit contains it.
- `scripts/check-secrets.ts` scans tracked files and full git history for the model ID and preview URL; it must pass before every push.
- Public exports scrubbed by `export-site.ts` (assert: no model ID, no preview URL, no API key, no request_ids).
- Social posts say "Sarvam's latest TTS model".

## 10. Leaderboard alignment

| Points | How this project earns them |
|---|---|
| Progress 25 | Public repo day 1 with API call; live Break Board link + demo video by day 5 |
| Build with Sarvam 30 | Early-access TTS + Saaras + 105B + Prism (4 used, capped at 3) |
| Streak 15 | Commit every day Dec 25–29 |
| Share 20 | Two posts: Day 1 "building a stress lab", Day 3 "what broke" |
| Feedback 10 | Structured report submitted via the Tally form |

## 11. Timeline (Dec 25–29, submit before 12 AM IST Dec 30)

- **Day 1 (Dec 25):** runner, suite, oracles, first full run; commit; post #1.
- **Day 2 (Dec 26):** local Break Board UI; analyze results; extend suite where it hurts; human spot-check; commit.
- **Day 3 (Dec 27):** Showcase Studio pipeline + scene; commit; post #2.
- **Day 4 (Dec 28):** static export + GitHub Pages deploy; feedback report; README; commit.
- **Day 5 (Dec 29):** polish, demo video, final submission form, feedback form; commit.

## 12. Risks and mitigations

- **STT oracle errors:** show transcript beside clip; human spot-check; label auto verdicts.
- **Pro latency spikes:** concurrency 2, 90s timeout, retries, cache.
- **Unknown Pro pricing:** log characters; check balance after first batch; cap suite at ~60 cases + ~20 retries.
- **GitHub Pages base path:** Vite `base: '/sarvam-break-lab/'`.
- **Time:** Break Lab first, so a partial build is still a complete submission.

## 13. Left to the builder

Exact case wording; UI visual design; oracle threshold tuning; ffmpeg concat details; GitHub Pages workflow; demo video script.
