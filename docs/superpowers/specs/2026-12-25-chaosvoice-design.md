# ChaosVoice — Design

**Date:** 2026-12-25
**Event:** Sarvam Year-End Hackathon (Dec 25–30, 2026) — Track 9: Beta Testers
**Status:** Draft for approval
**Supersedes (product scope):** `2026-12-25-sarvam-break-lab-design.md` (Break Lab becomes the evidence tab inside ChaosVoice)

## 1. Intent and why

**ChaosVoice** is an autonomous red-teaming fuzzer plus a sub-millisecond deterministic preflight shield for **Sarvam's latest TTS model** (early access). It finds where the model breaks, proves each break with audio and a transcript, compiles a safe plain-text fix rule, and heals the same input — before recorded audio ever ships.

Why this shape:
- The beta model is **REST-only, slow, 500-character, 12-tag, recorded-content oriented** (audiobooks, IVR prompts, dubbing, e-learning). Silent batch failures are the real pain: nobody wants 500 overnight segments where clip #342 reads `<break>` aloud.
- The hackathon rewards *"push them to the limit, build creative apps or wild test harnesses, and share hands-on product feedback."* ChaosVoice is the harness + the fix.
- We already have a working Break Lab (67-case suite, oracles, Break Board, Showcase, Lab review, 74 tests, live deploy). ChaosVoice evolves it instead of restarting.
- No local GPU models: everything runs on Node + ffmpeg + Sarvam APIs, so a 4GB GTX 1650 laptop is never the bottleneck.

## 2. Goals

- **Fuzzer:** 3-generation evolutionary loop — 8 seed traps → 105B mutator → judge → top-K expanded → repeat; ~50 TTS calls, pre-cached.
- **Judge:** Saaras STT + ffmpeg audio metrics → `S_break` 0–100 (WER/CER, tag leak, warnings, latency, leading-silence tax, stalls, duration drift, clipping).
- **Shield:** deterministic `shield(text)` in <1 ms applying safe JSON rules (`regex_replace`, `verbalize_inr`, `phonetic_map`, `strip_stray_angles`) with a 500-char post-shield chunker and 12-tag allowlist.
- **Healer:** 105B proposes one JSON rule for a broken case; it is validated against a 10-sentence golden set, appended to `rules.json`, and verified by a before/after TTS + Saaras pass proving `S_break` dropped.
- **UI:** Chaos home with Attack Tree, dual waveform diff (unshielded vs shielded, leading silence shaded), one-click Immunize, and a client-side Shield Playground that works on GitHub Pages with zero backend.
- **Cloud runner:** GitHub Actions `workflow_dispatch` runs fuzzing + healing + export on an Ubuntu runner and commits the cached data and clips back to the repo.
- **Keep:** Break Board, Showcase, Lab, Method as tabs; existing human verdicts as seed evidence.

## 3. Non-goals

- No live WebSocket streaming proxy (the beta model is REST-only).
- No SSML `<phoneme>` support (the model reads SSML aloud; shield strips it instead).
- No local Whisper / UTMOSv2 / local TTS models (device + time).
- No voice cloning, telephony/barge-in, or DNSMOS (cut unless 4+ hours remain).
- No arbitrary code execution from LLM output — rules are constrained JSON only.

## 4. Anti-goals

- Leaking the model ID or preview docs URL in any public artifact.
- Letting a greedy auto-generated regex corrupt clean text (golden-set guardrail).
- Letting `shield()` push a <500-char input over the 500-char API limit (chunker).
- Stripping or corrupting the 12 valid tags.
- Presenting a rule as "verified" without a before/after score drop.
- Breaking the existing live URL or the Dec 25 commit history.

## 5. Constraints

- **Repo name stays `sarvam-break-lab`** (live URL `https://gourav-shetty.github.io/sarvam-break-lab/` unchanged). Brand, UI, README, package name/description and docs say **ChaosVoice** everywhere else.
- **Confidentiality:** public name is "Sarvam's latest TTS model"; model ID only in untracked `.env` / GitHub secrets; no preview URL in tracked files; public exports scrubbed of request IDs.
- **Model contract:** REST `POST /text-to-speech`; 500 chars/request including tags; 12 tags only (`<happy> <sad> <angry> <fear> <confused> <lust> <whisper> <shout>`, `[LAUGH] [CRY] [SIGH] [COUGH]`); `speaker` required; 90s timeout; 150 req/min.
- **Stack:** TypeScript (Node 24, Express, Vite + React, Vitest) — the pasted Python modules become TS modules in the existing repo (no second stack).
- **Deadline:** 12 AM IST Dec 30, 2026; today is Dec 25 (~4.5 days).
- **Credits:** 1,100 total; fuzzer budget ~50 TTS calls + ~10 heal/verify calls.
- **Device:** no local GPU models; GitHub Actions Ubuntu runner has ffmpeg + Node.

## 6. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | **Evolve the existing repo into ChaosVoice** | Keeps runner, oracles, UI, deploy, 74 tests, Dec 25 commits; some Break Lab surface remains as tabs | **Chosen** |
| B | New clean `chaosvoice` repo | Cleaner history; loses streak commits, deploy history, time | Rejected |
| C | Narrow ChaosVoice only (fuzzer + shield) | Less scope; loses evidence page and creative-app half | Rejected |

## 7. Decisions made with the human partner

- **Q1:** Approach A — evolve the existing repo.
- **Q2:** Chaos is the home page; Break Board, Showcase, Lab, Method are tabs.
- **Q3:** **Keep repo name `sarvam-break-lab`**; brand ChaosVoice everywhere else. No redirect stub needed.
- **Q4:** Fuzzer budget: 3 generations, 8 seeds, 3 children per seed, top 3 expanded (~50 TTS calls), pre-cached.
- **Q5:** Keep Break Lab results and human verdicts as seed evidence in the Break Board tab.
- **Addition 1 — zero-local execution:** GitHub Actions `workflow_dispatch` runs fuzzing + healing + export in the cloud and commits cached data/clips; `shield(text)` is mirrored client-side so the Shield Playground works on GitHub Pages with no backend.
- **Addition 2 — 500-char post-shield guard:** `shield()` returns `chunks: string[]`, each ≤500 chars, split at sentence boundaries after rule application; the immunize path synthesizes all chunks and concatenates.
- **Addition 3 — 12-tag allowlist:** shield preserves properly formed valid tags (and their closing forms), strips unsupported/malformed markup; the fuzzer includes a tag-overcrowding/nesting mutation.
- **Addition 4 — closed-loop verification:** every auto rule must (a) leave a 10-sentence golden set unchanged and (b) be verified by a before/after TTS + Saaras pass proving `S_break` dropped; both clips cached for the dual-waveform diff.

### 7.1 Builder calls (settled after reviewer check)

- **Fuzzer loop shape:** gen 0 = 8 seeds; gen 1 expands **all 8 seeds** (24 children); gen 2 expands top 3 (9 children); gen 3 expands top 3 (9 children) = **50 TTS calls** — matches Q4 and the ~50 budget.
- **Healer "before" is the cached fuzzer result**, not a fresh pass. `healFailure` receives the node's cached `{score, result}` (looked up from `out/chaos/latest.json` by `/api/immunize`); only the "after" clip is freshly synthesized. No doubled TTS/STT calls, no latency-noise sensitivity.
- **Rule is appended only after the proof passes.** Order: shape → golden set → must-change → valid-tag preservation → synthesize shielded + evaluate → if `after.score < before.score` append to `rules.json`, else reject (nothing written). UI shows the rejected rule and reason.
- **"Never remove valid tags" is enforced programmatically:** compare the multiset of valid tags (12 opening tags + their closing forms) in `shield(original, existing)` vs `shield(original, [...existing, rule])`; any valid tag lost → reject. The golden set includes two sentences with valid tags.
- **Unknown square-bracket tags are stripped:** new default rule `strip-unknown-bracket-tags` removes `[...]` tokens that are not `[LAUGH] [CRY] [SIGH] [COUGH]` (so `[YAWN]`, `[/LAUGH]`, `[whispering]` go).
- **No Python modules exist** — the pasted plan was prose. The TS spike (`runner/shield.ts`) is the reference; build from §8.1.
- **Cloud workflow deploy:** `chaos.yml` commits with `GITHUB_TOKEN` (which does not trigger `push` workflows), so `deploy.yml` also gets a `workflow_run` trigger on the chaos workflow. `export-site.ts` skips the Break Board export when `out/runs` is missing (keeps the committed `break-board.json`); `.gitignore` widens to `!web/public/audio/**/*.mp3`.
- **Healer retries once:** up to 2 candidate rules; a rejection reason is appended to the second prompt. Static checks (golden, must-change, tag preservation) run before any TTS/STT; the before/after proof runs only for candidates that pass them.
- **Mutator speaker/language allowlist:** only the 17 Pro-compatible voices used in the suite and their matching language codes; unknown/Flash-only voices (e.g. `barsha_or_stories`) are rejected. Mutations keep the seed's speaker/language unless the trap is code-switching.
- **Code-mixed WER:** mutations whose text mixes Latin and Indic scripts get `skipWer: true` (Saaras returns Devanagari for Hinglish); clips >29s skip STT as before, so length-limit traps rely on latency/duration/warnings rather than WER.

## 8. Architecture

```
runner/
  shield-core.ts     pure: types, indianNumberWords, validateRule, shield(text, rules) -> {text, chunks, applied, elapsedMs}, splitForTts, GOLDEN_SET, checkGoldenSet
  shield.ts          fs: loadRules, saveRules, appendRule; re-exports core
  audio.ts           + leadingSilenceSec, maxStallSec, stallCount
  chaos.ts           breakScore, mutateSeeds (105B), healFailure (105B + golden set + before/after verify), runChaos (3-gen loop), SEEDS
  sarvam.ts          existing client (tts, stt, chat, prism)
  run.ts             existing runSuite (used by chaos with an isolated work dir)
server/
  app.ts             + POST /api/shield, POST /api/immunize
  index.ts           wires shield + immunize (105B healer + TTS + STT)
scripts/
  run-chaos.ts       CLI: run fuzzer, write out/chaos/latest.json, print tree summary
  immunize.ts        CLI: heal the top break, verify, write out/chaos/immunized.json
  export-site.ts     + export chaos.json, chaos clips, peaks, immunized before/after, shield-rules.json
data/
  shield-rules.json  committed deterministic rules (hot-reloadable)
  showcase-script.json
web/src/
  pages/Chaos.tsx    Attack Tree, dual waveform, Immunize, Shield Playground
  components/Waveform.tsx
  lib/shield-client.ts  wraps shield-core + fetched rules for the browser
  lib/data.ts        + loadChaos(), loadShieldRules()
.github/workflows/
  deploy.yml         existing Pages deploy
  chaos.yml          workflow_dispatch: run chaos + immunize + export + commit
```

### 8.1 Shield engine (`runner/shield-core.ts`)

Rule types (safe JSON only):
- `regex_replace`: `{id, type, pattern, flags?, replacement, description?}` — pattern ≤300 chars, flags subset `gimsuy`.
- `phonetic_map`: `{id, type, map: Record<string,string>, description?}` — ASCII keys use word-boundary replacement; non-ASCII keys (e.g. `<खुश>`) use literal replacement.
- `verbalize_inr`: converts `₹1,50,000/-`, `Rs. 2,50,00,000`, `INR 99` to Indian-numbering words ("one lakh fifty thousand rupees").
- `strip_stray_angles`: removes `<`/`>` characters that are not part of a valid tag (12 opening tags + their closing forms).

`shield(text, rules)`:
1. Apply rules in order; record `{ruleId, description, before, after}` for each rule that changed the text.
2. `splitForTts(text, 500)` → `chunks` (sentence boundaries `. ! ? ।` and newlines; fall back to commas/spaces; hard split last).
3. Return `{original, text, chunks, applied, elapsedMs}`; `elapsedMs` measured with `performance.now()`.

Default rules (`data/shield-rules.json`): `ssml-break` (`<break…>` → `... `), `strip-html` (excludes the 12 valid tags), `markdown-bold`, `markdown-italic-star`, `markdown-italic-underscore`, `closed-sound-tag` (`[/LAUGH]` → removed), `strip-unknown-bracket-tags` (removes `[...]` tokens that are not `[LAUGH] [CRY] [SIGH] [COUGH]`), `devanagari-tags` (map to English tags), `inr-amounts`, `phonetic-map` (SQL→sequel, GUI→gooey, API→A P I, URL→U R L, JSON→jason, OAuth→oh auth), `strip-urls`, `strip-emoji`, `strip-stray-angles`, `collapse-spaces`.

### 8.2 Judge additions (`runner/audio.ts`)

`AudioMetrics` gains:
- `leadingSilenceSec`: time until the first 20ms window with RMS ≥ 0.01.
- `maxStallSec`: longest gap between consecutive voiced windows.
- `stallCount`: number of gaps > 0.8s.

### 8.3 Break score (`runner/chaos.ts`)

```
S_break = min(100,
    (verdict === FAIL ? 25 : verdict === WARN ? 10 : 0)
  + min(1, wer ?? 0) * 25
  + (tagLeak ? 15 : 0)
  + (warnings.length > 0 ? 10 : 0)
  + (latencyMs > 10000 ? 10 : 0)
  + (maxStallSec > 0.8 ? 10 : 0)
  + (leadingSilenceSec > 0.5 ? 5 : 0)
  + (clippingRatio > 0.001 ? 10 : 0)
  + (durationDrift > 0.6 ? 10 : 0)
)
```
`durationDrift = |durationSec − chars/14| / (chars/14)`.

### 8.4 Fuzzer (`runner/chaos.ts`)

- **Seeds (8):** `tag-ssml`, `tag-markdown`, `tag-closed-sound`, `tag-devanagari-tag`, `limits-currency`, `lang-hinglish`, `tag-whisper`, plus a new `tag-overcrowd` seed (`<happy><sad><angry><fear><whisper><shout>Wait... what was that? [LAUGH][CRY][SIGH][COUGH]`).
- **Mutator:** 105B (`client.chat`) receives the seed text, trap, score and the 12-tag/500-char contract; returns 3 children as JSON `{text, language_code, speaker, trap, why}`. Traps: markup leakage, tag abuse, tag overcrowding/nesting, code-switch + Indian currency, homographs/context starvation, phonetic collisions, length limits. Validated (1–500 chars, known speaker/language, dedupe), ids `mut-g<gen>-<n>`.
- **Loop:** gen 0 = 8 seeds → gen 1 = all 8 seeds expanded (24 children) → gen 2 = top 3 by `S_break` (9 children) → gen 3 = top 3 (9 children) = 50 TTS calls. Stop early if no children validate. Mutations whose text mixes Latin and Indic scripts get `skipWer: true`.
- **Isolation:** `runSuite` work dir is `out/chaos` (runs/audio under it) so the Break Board's `out/runs` latest-run selection is untouched.
- **Output:** `out/chaos/latest.json` = `{runId, startedAt, finishedAt, nodes: [{id, parentId, generation, text, language_code, speaker, trap, score, result}], summary: {total, breaks, maxScore, byGeneration}}`; `breaks` = nodes with score ≥ 35.

### 8.5 Healer (`runner/chaos.ts`)

`healFailure(client, {caseId, text, transcript, findings, language_code, speaker, before}, rulesPath)`:
1. 105B prompt returns `{"rule": {...}}` or `{"rule": null}`; allowed types are the four shield rule types; constraints: pattern ≤200 chars, flags `g/i/u`, never remove valid tags, must change the original text. Up to 2 attempts; a rejection reason is appended to the second prompt.
2. Validate shape (`validateRule`); reject `null`.
3. **Golden-set guardrail:** apply `shield(golden, [...existing, rule])` vs `shield(golden, existing)` for each of 10 clean sentences (two of them contain valid tags); any change → reject.
4. **Must fix:** `shield(original, [...existing, rule]).text` must differ from `shield(original, existing).text`.
5. **Valid-tag preservation:** the multiset of valid tags (12 opening + closing forms) must be identical before and after the candidate rule; any loss → reject.
6. **Before/after proof:** synthesize shielded chunks (TTS + concat if >1 chunk), run Saaras + `evaluateCase` + `breakScore`; `before` is the cached fuzzer result. If `after.score < before.score`, append the rule to `rules.json` with id `auto-<caseId>-<n>`; otherwise reject and write nothing. Return `{rule, shielded, applied, elapsedMs, before: {score, result}, after: {score, result, audioFile}}`.

### 8.6 UI

- **Nav:** Chaos (#/) · Break Board (#/board) · Showcase (#/showcase) · Lab (#/lab) · Method (#/method). Brand: **ChaosVoice**.
- **Chaos page:**
  - Hero: "ChaosVoice — break it, then heal it." One-line pitch + stats (nodes, breaks, max score, generations).
  - **Attack Tree:** columns per generation; node cards with score badge (red ≥35, amber 15–34, green <15), trap, text snippet, verdict; click selects; audio player.
  - **Dual Waveform Card:** unshielded vs shielded SVG waveforms from cached peaks; leading silence shaded; badges for WER, stall, clipping, score before → after; audio players.
  - **⚡ Immunize:** on the static site shows the precomputed immunized example; with the local server running it calls `POST /api/immunize` for a live heal and renders the new rule, elapsed ms, and healed waveform.
  - **Shield Playground:** textarea + live client-side `shield(text)` (bundled `shield-core` + fetched `shield-rules.json`); shows shielded text, chunks, applied rules and elapsed ms — works on GitHub Pages with zero backend.
- **Waveform component:** SVG bars from `peaks: number[]`; leading-silence overlay; duration label.

### 8.7 Server additions

- `POST /api/shield {text}` → `{original, text, chunks, applied, elapsedMs}`.
- `POST /api/immunize {caseId, text, transcript?, findings?, language_code?, speaker?}` → runs `healFailure`, returns `{rule, shielded, applied, elapsedMs, before, after}`; saves healed audio under `out/chaos/immunized/`.

### 8.8 Cloud runner (`.github/workflows/chaos.yml`)

- `on: workflow_dispatch` with optional inputs (`generations`, `children`, `topK`).
- `permissions: contents: write`.
- Steps: checkout → setup-node 24 → `npm ci` → `npm run chaos` → `npm run immunize` → `npm run export:site` → commit `web/public/data`, `web/public/audio`, `data/shield-rules.json` if changed → push.
- **Deploy trigger:** a push made with `GITHUB_TOKEN` does not trigger `push` workflows, so `deploy.yml` also gets `workflow_run: { workflows: ["ChaosVoice fuzz"], types: [completed] }`.
- `export-site.ts` skips the Break Board export when `out/runs` is missing (keeps the committed `break-board.json`); `.gitignore` widens to `!web/public/audio/**/*.mp3`.
- Secrets: `SARVAM_API_KEY`, `TTS_MODEL`, `PREVIEW_HOST` (repo Actions secrets; never printed).
- ffmpeg is preinstalled on `ubuntu-latest`; no Python needed.

### 8.9 Static export additions (`scripts/export-site.ts`)

- Copy `data/shield-rules.json` → `web/public/data/shield-rules.json`.
- Read `out/chaos/latest.json`; scrub each node result (`requestId` removed, embedded IDs redacted); convert node clips to 64kbps mono mp3 under `web/public/audio/chaos/`; compute `peaks` (60 bars) from the WAV before conversion; rewrite `audioFile`; write `web/public/data/chaos.json`.
- Read `out/chaos/immunized.json`; copy before/after clips, compute peaks, scrub, include as `immunized`.
- `assertPublicSafe` on `chaos.json` and `shield-rules.json`.

## 9. Confidentiality checklist

- Public name: "Sarvam's latest TTS model"; no model ID, preview URL, API key or request IDs in tracked files, UI, exports, demo video or posts.
- `check:secrets` runs before every push; GitHub secrets hold `SARVAM_API_KEY`, `TTS_MODEL`, `PREVIEW_HOST`.
- Chaos/immunized exports scrubbed by `scrubRun`/`redactRequestIds` + `assertPublicSafe`.

## 10. Leaderboard alignment

| Points | How ChaosVoice earns them |
|---|---|
| Progress 25 | Public repo + live link + README + demo video |
| Build with Sarvam 30 | Early-access TTS + Saaras + 105B + Prism (4 used, capped at 3) |
| Streak 15 | Daily commits Dec 25–29 (same repo) |
| Share 20 | Two posts: "ChaosVoice — break it, then heal it"; "what the fuzzer found" |
| Feedback 10 | Structured report with chaos findings, shield rules and request IDs |

## 11. Timeline (Dec 25–29, submit before 12 AM IST Dec 30)

- **Day 1 (Dec 25, remaining):** shield-core + rules + tests; audio metrics additions; chaos.ts (score, mutator, healer, loop) + tests; server endpoints; run chaos + immunize for real; export.
- **Day 2 (Dec 26):** Chaos UI (Attack Tree, Waveform, Immunize, Shield Playground); rebrand to ChaosVoice; deploy; GitHub Actions `chaos.yml` + secrets.
- **Day 3 (Dec 27):** polish, README/docs/social/demo script update; verify cloud workflow end-to-end.
- **Day 4 (Dec 28):** demo video, feedback report, Tally form, final submission.
- **Day 5 (Dec 29):** buffer, human spot-checks, final checks.

## 12. Risks and mitigations

- **105B returns invalid JSON for mutations/rules:** parse with fence stripping; validate; retry once; skip invalid children; healer returns `{rule: null}` gracefully.
- **Auto rule too greedy:** golden-set guardrail + must-change check + before/after score drop.
- **Currency verbalization overflows 500 chars:** `splitForTts` chunks + chunked synthesis in immunize.
- **Credits/time:** ~50 TTS calls for chaos + ~10 for heal/verify; pre-cache; cache hits for seeds.
- **GitHub Actions secrets missing:** document setup; local CLI remains the fallback.
- **Static site has no backend:** Shield Playground is client-side; Immunize shows precomputed example on static, live only with local server.
- **Time:** shield + chaos core first; UI second; cloud workflow third.

## 13. Left to the builder

Exact mutator/healer prompt wording; Attack Tree layout details; waveform bar count; golden-set sentences; demo video script; social post copy.
