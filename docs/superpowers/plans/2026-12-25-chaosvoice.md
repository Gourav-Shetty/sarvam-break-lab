# ChaosVoice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evolve the existing Break Lab repo into **ChaosVoice** — an evolutionary red-teaming fuzzer plus a sub-millisecond deterministic preflight shield for Sarvam's latest TTS model, with an Attack Tree UI, dual-waveform diff, one-click Immunize, a client-side Shield Playground, and a GitHub Actions cloud runner.

**Architecture:** Pure `shield-core` (rules → text + ≤500-char chunks, <1 ms) shared by Node and the browser; `chaos.ts` runs the 3-generation 105B mutator → TTS → Saaras/ffmpeg judge loop and the 105B healer (golden set + tag preservation + before/after proof); `server/` exposes `/api/shield` and `/api/immunize`; `web/` renders Chaos home + existing tabs; `chaos.yml` runs fuzz + immunize + export in the cloud and commits cached data; `deploy.yml` redeploys via `workflow_run`.

**Tech Stack:** Node 24, TypeScript strict (ESM), Express 4, `sarvamai@1.1.27-alpha.1`, Vitest, Supertest, Vite + React, ffmpeg, GitHub Actions, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-25-chaosvoice-design.md`

## Global Constraints

- **Repo name stays `sarvam-break-lab`**; live URL stays `https://gourav-shetty.github.io/sarvam-break-lab/`. Brand, UI, README, package name/description and docs say **ChaosVoice** everywhere else.
- Public name for the model is **"Sarvam's latest TTS model"**. Model ID only in untracked `.env` / GitHub Actions secrets; no preview URL, API key or request ID in tracked files, UI, exports, demo video or posts.
- TTS: REST only; 500 chars/request including tags; 12 tags only (`<happy> <sad> <angry> <fear> <confused> <lust> <whisper> <shout>`, `[LAUGH] [CRY] [SIGH] [COUGH]`); `speaker` required; 90s timeout.
- **Baseline vs auto rules:** `data/shield-rules.json` = baseline rules; `data/shield-auto-rules.json` = auto-compiled rules (starts empty). Production `shield()` uses baseline + auto. The healer's must-change and golden-set checks run against **auto rules only**, so baseline rules never starve the healer.
- **Chunking:** `shield()` returns `chunks: string[]`, each ≤500 chars, split at sentence boundaries; if a split lands inside an open valid emotion tag, close it on chunk N and reopen it on chunk N+1.
- **ReDoS guard:** `validateRule` rejects nested/stacked quantifiers; the golden-set check rejects any candidate whose shield run takes ≥5 ms.
- **Healer order:** shape → golden set → must-change (vs auto) → valid-tag preservation → synthesize shielded + evaluate → append only if `after.score < before.score`.
- **Pre-immunize top 3–5 distinct break nodes** (distinct by trap), keyed by node id in `out/chaos/immunized.json`.
- **Cloud first:** get `chaos.yml` running early so the heavy fuzz batch runs on GitHub's Ubuntu runner, not the laptop.
- Commit daily Dec 25–29; deadline 12 AM IST Dec 30.

## Review Focus

- Auto rule that removes valid tags or mutates clean text → rejected by golden set / valid-tag preservation.
- `shield()` on >500-char text with an open `<happy>` across a sentence boundary → chunks balanced (`</happy>` then `<happy>`), each ≤500.
- ReDoS pattern from 105B (`(a+)+$`, `(a*)*`, `(a{1,5})+`) → `validateRule` rejects; golden-set timing ≥5 ms rejects.
- Healer on a break already covered by baseline rules → must-change is checked against auto rules only, so a real `auto-*` rule is still synthesized and verified.
- Cloud workflow on a fresh runner with no `out/runs` → `export-site` skips Break Board (keeps committed JSON), chaos clips are committed via widened `.gitignore`, and `deploy.yml` runs via `workflow_run`.

---

### Task 1: Shield core, rules split, chunking, ReDoS guard

**Files:**
- Create: `runner/shield-core.ts` (pure, no Node imports)
- Rewrite: `runner/shield.ts` (fs helpers; re-exports core)
- Create: `data/shield-auto-rules.json` (`{"version":1,"rules":[]}`)
- Modify: `data/shield-rules.json` (add `strip-unknown-bracket-tags`, `strip-stray-angles`)
- Test: `tests/shield.test.ts`

**Interfaces:**
- Produces: `ShieldRule` (types `regex_replace`, `phonetic_map`, `verbalize_inr`, `strip_stray_angles`); `ShieldResult {original, text, chunks, applied, elapsedMs}`; `shield(text, rules): ShieldResult`; `splitForTts(text, max=500): string[]`; `validateRule(rule): string[]`; `indianNumberWords(n): string`; `GOLDEN_SET: string[]`; `checkGoldenSet(candidate, existing, golden?): {ok: boolean; reason?: string}`; `loadRules(path)`, `saveRules(path, file)`, `appendRule(path, rule)`, `loadAllRules(baselinePath, autoPath)`.

- [ ] **Step 1: Write failing tests in `tests/shield.test.ts`**
  - SSML `<break time="1s"/>Wait for it.` → `... Wait for it.`
  - Markdown `**Listen** to me. _Please_.` → `Listen to me. Please.`
  - `[/LAUGH] That was close.` → `That was close.`; `[YAWN] I should sleep.` → `I should sleep.`
  - `<खुश>आप आ गए!` → `<happy>आप आ गए!`
  - Valid tags untouched: `<fear>Who's there? <happy>Oh, it's you! [LAUGH]</happy> Come in.`
  - INR: `₹1,50,000/-` → `one lakh fifty thousand rupees`; `Rs. 2,50,00,000` → `two crore fifty lakh rupees`; `₹99` → `ninety nine rupees`.
  - Phonetic `SQL` → `sequel`; URL and emoji stripped; stray `<`/`>` removed while valid tags survive.
  - `elapsedMs < 10`.
  - **Chunking:** a >500-char text with `<happy>` open across sentence boundaries → every chunk ≤500, chunk N ends with `</happy>`, chunk N+1 starts with `<happy>`; a 430-char text with `₹1,45,678` expands >500 and splits cleanly.
  - **ReDoS:** `validateRule({type:"regex_replace", pattern:"(a+)+$"})`, `(a*)*`, `(a{1,5})+` all return problems; `(?:ab)+` is accepted.
  - **Golden set:** `checkGoldenSet` rejects a rule that changes any golden sentence; accepts a rule that leaves all 10 unchanged.
  - `appendRule` persists to a temp file and `shield` applies it.

- [ ] **Step 2: Run `npx vitest run tests/shield.test.ts` — expect failure.**

- [ ] **Step 3: Implement `runner/shield-core.ts`**
  - `shield(text, rules)`: apply rules in order; record applied; `chunks = splitForTts(text, 500)`; `elapsedMs = performance.now() - start`.
  - `splitForTts(text, max)`: split into sentences on `. ! ? ।` and newlines; accumulate into chunks; track open emotion tags (`<happy>`…`<shout>`) and closing forms; before adding a sentence that would exceed `max` (including closing tags), append closing tags to the current chunk and prepend reopening tags to the next; if a single sentence exceeds `max`, split at commas/spaces; hard-split last resort; every chunk ≤ `max`.
  - `validateRule`: shape checks + ReDoS heuristic: reject if pattern matches `/\([^)]*[+*][^)]*\)\s*[+*{]/` or `/(\+|\*|\{[\d,]+\})\s*(\+|\*|\{[\d,]+\})/`; pattern ≤300 chars; flags subset `gimsuy`.
  - `strip_stray_angles`: protect valid tags (`<happy>`…`<shout>`, `</happy>`…`</shout>`) with placeholders, remove remaining `<`/`>`, restore.
  - `GOLDEN_SET`: 10 clean sentences (English + Hinglish, two containing valid tags, none containing ₹/SQL/URLs/emoji/markup).
  - `checkGoldenSet(candidate, existing, golden = GOLDEN_SET)`: compare `shield(g, [...existing, candidate])` vs `shield(g, existing)`; any change → `{ok:false, reason}`; also reject if elapsed ≥5 ms.

- [ ] **Step 4: Implement `runner/shield.ts`** — `loadRules`, `saveRules`, `appendRule`, `loadAllRules(baseline, auto)`; re-export everything from `shield-core`.

- [ ] **Step 5: Run `npm test` — expect PASS. Commit.**

```bash
git add runner/shield-core.ts runner/shield.ts data/shield-rules.json data/shield-auto-rules.json tests/shield.test.ts
git commit -m "feat: add ChaosVoice shield core with chunking and ReDoS guard"
```

---

### Task 2: Audio metrics — leading silence, stalls

**Files:**
- Modify: `runner/audio.ts`, `runner/types.ts`
- Test: `tests/audio.test.ts`

**Interfaces:**
- Produces: `AudioMetrics` gains `leadingSilenceSec: number`, `maxStallSec: number`, `stallCount: number`.

- [ ] **Step 1: Write failing tests** — synthetic WAV: 0.5s silence + 1s sine + 1s silence + 1s sine → `leadingSilenceSec ≈ 0.5`, `stallCount === 1`, `maxStallSec ≈ 1.0`; pure sine → `leadingSilenceSec ≈ 0`, `stallCount === 0`.
- [ ] **Step 2: Run `npm test` — expect failure.**
- [ ] **Step 3: Implement** in `computeMetrics`: 20ms windows, voiced if RMS ≥ 0.01; leading silence = first voiced window start; gaps between consecutive voiced windows > 0.8s → `stallCount++`, `maxStallSec = max(gap)`.
- [ ] **Step 4: Run `npm test` — expect PASS. Commit.**

```bash
git add runner/audio.ts runner/types.ts tests/audio.test.ts
git commit -m "feat: add leading-silence and stall metrics"
```

---

### Task 3: Chaos core — score, mutator, healer, loop

**Files:**
- Create: `runner/chaos.ts`
- Test: `tests/chaos.test.ts`

**Interfaces:**
- Produces: `breakScore(c: CaseResult): number`; `SEEDS: Case[]` (8, including `tag-overcrowd`); `mutateSeeds(client, parent: {text, trap, score, speaker, language_code}, opts?): Promise<Mutant[]>`; `healFailure(client, input: HealInput, rulesPath: string, opts?): Promise<HealResult>`; `runChaos(client, opts?): Promise<ChaosRun>`; types `ChaosNode`, `ChaosRun`, `HealInput`, `HealResult`, `ImmunizedItem`.

- [ ] **Step 1: Write failing tests in `tests/chaos.test.ts`**
  - `breakScore`: clean PASS → 0; FAIL with WER 0.5 + tag leak → ≥ 25 + 12 + 15; WARN word-drop 0.17 → ~14; stall/clipping add points; capped at 100.
  - `mutateSeeds`: fake `chat` returns 3 valid children JSON → returns 3; rejects a child with a Flash-only speaker (`barsha_or_stories`) or >500 chars; dedupes.
  - `healFailure`:
    - candidate rule passes golden set, must-change (vs auto rules), tag preservation, and after.score < before.score → appended to temp auto rules file with id `auto-*`, returns `{rule, before, after}`.
    - rule that changes a golden sentence → rejected, nothing appended.
    - rule that removes `<happy>` → rejected.
    - rule that doesn't change the original (vs auto) → rejected.
    - after.score >= before.score → rejected, nothing appended.
    - invalid JSON first, valid second → retries once and succeeds.
  - `runChaos` with a fake client and small opts (`seeds: 2, children: 2, topK: 1, generations: 2`) → node count = 2 + 4 + 2 = 8; parent links set; `summary.breaks` counts score ≥ 35; writes `out/chaos/latest.json` in a temp outDir.
- [ ] **Step 2: Run `npm test` — expect failure.**
- [ ] **Step 3: Implement `runner/chaos.ts`**
  - `breakScore` per spec §8.3 (verdict, WER, tag leak, warnings, latency, stall, leading silence, clipping, duration drift).
  - `SEEDS`: `tag-ssml`, `tag-markdown`, `tag-closed-sound`, `tag-devanagari-tag`, `limits-currency`, `lang-hinglish`, `tag-whisper`, plus `tag-overcrowd` (`<happy><sad><angry><fear><whisper><shout>Wait... what was that? [LAUGH][CRY][SIGH][COUGH]`).
  - `mutateSeeds`: 105B prompt with the 12-tag/500-char contract and trap list (including tag overcrowding/nesting); parse JSON with fence stripping; validate 1–500 chars, speaker in the 17-voice Pro allowlist, language matches speaker, dedupe; cap 3.
  - `healFailure`: 105B prompt returns `{"rule": {...}}` or `{"rule": null}`; up to 2 attempts; `existing = loadRules(autoPath).rules`; checks in order: `validateRule` → `checkGoldenSet` → must-change vs auto → valid-tag multiset preservation → synthesize shielded chunks (TTS + ffmpeg concat if >1 chunk) → STT → `evaluateCase` → `breakScore`; append only if `after.score < before.score`; return result with `before` (cached) and `after`.
  - `runChaos`: gen 0 = 8 seeds; gen 1 = all 8 expanded (24 children); gen 2 = top 3 (9); gen 3 = top 3 (9); `runSuite` work dir `out/chaos`; code-mixed mutations get `skipWer: true`; write `out/chaos/latest.json`.
- [ ] **Step 4: Run `npm test` — expect PASS. Commit.**

```bash
git add runner/chaos.ts tests/chaos.test.ts
git commit -m "feat: add ChaosVoice fuzzer, healer and break score"
```

---

### Task 4: Server endpoints + CLI scripts

**Files:**
- Modify: `server/app.ts`, `server/index.ts`, `package.json`
- Create: `scripts/run-chaos.ts`, `scripts/immunize.ts`
- Test: `tests/app.test.ts`

**Interfaces:**
- Produces: `POST /api/shield {text}` → `ShieldResult`; `POST /api/immunize {caseId}` → `ImmunizedItem` (looks up node in `out/chaos/latest.json`, calls `healFailure`, saves healed audio under `out/chaos/immunized/`); `npm run chaos`; `npm run immunize`.

- [ ] **Step 1: Write failing tests** — `/api/shield` returns shielded text + chunks + elapsedMs; `/api/immunize` with a fake impl returns 200 and unknown caseId returns 404.
- [ ] **Step 2: Implement** endpoints and scripts; `scripts/run-chaos.ts` prints generation summary; `scripts/immunize.ts` pre-immunizes top 3 distinct-trap break nodes and writes `out/chaos/immunized.json` (`{items: ImmunizedItem[]}`).
- [ ] **Step 3: Run `npm test` — expect PASS. Commit.**

```bash
git add server/app.ts server/index.ts scripts/run-chaos.ts scripts/immunize.ts package.json tests/app.test.ts
git commit -m "feat: add shield and immunize endpoints and chaos CLIs"
```

---

### Task 5: Cloud runner — chaos.yml, export-site, secrets, first cloud run (Day 1 priority)

**Files:**
- Create: `.github/workflows/chaos.yml`
- Modify: `.github/workflows/deploy.yml`, `scripts/export-site.ts`, `.gitignore`

**Interfaces:**
- `chaos.yml`: `workflow_dispatch` inputs `generations`, `children`, `topK`; permissions `contents: write`; steps: checkout → setup-node 24 → `npm ci` → `npm run chaos` → `npm run immunize` → `npm run export:site` → commit `web/public/data`, `web/public/audio`, `data/shield-auto-rules.json` if changed → push.
- `deploy.yml`: add `workflow_run: { workflows: ["ChaosVoice fuzz"], types: [completed] }`.
- `export-site.ts`: skip Break Board when `out/runs` missing; export `chaos.json` (scrubbed nodes, clips → `web/public/audio/chaos/`, 60-bar peaks), `immunized.json` (before/after clips + peaks), `shield-rules.json` (baseline + auto merged), `shield-auto-rules.json`; `assertPublicSafe` on all.
- `.gitignore`: `!web/public/audio/**/*.mp3`.

- [ ] **Step 1: Implement export-site additions + workflow files + .gitignore.**
- [ ] **Step 2: Set repo secrets** (`gh secret set SARVAM_API_KEY`, `TTS_MODEL`, `PREVIEW_HOST` from `.env`, never printed).
- [ ] **Step 3: Commit, push, trigger `gh workflow run chaos.yml`, watch it, verify committed `web/public/data/chaos.json` + clips + `shield-auto-rules.json` and the redeployed Pages site.**
- [ ] **Step 4: Commit any fixes.**

```bash
git add .github/workflows/chaos.yml .github/workflows/deploy.yml scripts/export-site.ts .gitignore
git commit -m "feat: add ChaosVoice cloud fuzz workflow and chaos export"
```

---

### Task 6: UI — Chaos home, Attack Tree, waveform, Immunize, Shield Playground, rebrand

**Files:**
- Create: `web/src/lib/shield-client.ts`, `web/src/components/Waveform.tsx`, `web/src/pages/Chaos.tsx`
- Modify: `web/src/App.tsx`, `web/src/lib/data.ts`, `web/src/styles.css`, `web/index.html`, `web/src/pages/Method.tsx`

**Interfaces:**
- `loadChaos(): Promise<ChaosPublic | null>`; `loadShieldRules(): Promise<ShieldRule[]>`; `Waveform({peaks, leadingSilenceSec, durationSec, tone})`.

- [ ] **Step 1: Implement `shield-client.ts`** — imports `shield` from `../../../runner/shield-core`, fetches `/data/shield-rules.json` + `/data/shield-auto-rules.json`, merges, exposes `runShield(text)`.
- [ ] **Step 2: Implement `Waveform.tsx`** — SVG bars from peaks; leading-silence overlay; duration label.
- [ ] **Step 3: Implement `Chaos.tsx`** — hero ("ChaosVoice — break it, then heal it."), stats, Attack Tree columns by generation (score badges, trap, text, verdict, click to select, audio), Dual Waveform Card (before vs after, badges, audio), ⚡ Immunize (precomputed item by node id; live via `/api/immunize` when server is up), Shield Playground (textarea + live client-side shield, chunks, applied rules, elapsed ms).
- [ ] **Step 4: Rebrand + routes** — brand "ChaosVoice"; nav Chaos (#/) · Break Board (#/board) · Showcase · Lab · Method; `index.html` title; footer.
- [ ] **Step 5: Run `npm test`, `npm run web:build` — expect PASS. Commit.**

```bash
git add web
git commit -m "feat: add ChaosVoice mission control UI and rebrand"
```

---

### Task 7: Docs, deploy verification, final review

**Files:**
- Modify: `README.md`, `docs/demo-script.md`, `docs/social-posts.md`, `docs/submission-checklist.md`, `web/src/pages/Method.tsx`

- [ ] **Step 1: Update docs** — ChaosVoice name/pitch, new URLs unchanged, Attack Tree/Immunize/Shield Playground, cloud workflow, 2-minute demo flow, social posts, submission checklist.
- [ ] **Step 2: Push, verify live site** (Playwright snapshot: Chaos home renders, Attack Tree nodes, Shield Playground works, no console errors).
- [ ] **Step 3: Fresh reviewer subagent on the branch; fix Critical/Important with TDD; update docs; push.**
- [ ] **Step 4: Final commit + report.**

---

## Self-review notes

- Spec coverage: §8.1 shield (Task 1), §8.2 metrics (Task 2), §8.3–8.5 chaos/healer (Task 3), §8.7 server (Task 4), §8.8–8.9 cloud/export (Task 5), §8.6 UI (Task 6), docs/review (Task 7).
- Safeguards: baseline vs auto rules (Task 1 + 3), tag-balanced chunking (Task 1), ReDoS guard (Task 1), pre-immunize top 3–5 (Task 4), cloud-first (Task 5).
- Review Focus tests live in Tasks 1, 3, 5.
