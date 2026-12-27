# Hero Editorial Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the consumer Home hero with the cream Swiss print-editorial `.hero-editorial` section, bound to 3 real `chaos.json` before/after specimens, leaving every other section and all lab pages unchanged.

**Architecture:** A pure `hero-data.ts` module selects specimens and computes a token diff and ledger from `chaos.json`; `HeroEditorial.tsx` renders the top instrument bar, 45/55 split, ledger and live audio-diff console; `hero.css` scopes every token and selector under `.hero-editorial`. `Home.tsx` swaps its old hero block for the component. A small route helper keeps in-page anchors (`#demo`, `#fixes`, `#modes`) on Home.

**Tech Stack:** React + TypeScript + Vite, plain CSS, Vitest (node environment), Playwright (verification only), existing `runner/shield-core.ts` via `web/src/lib/shield-client.ts`.

**Spec:** `docs/superpowers/specs/2026-12-27-hero-editorial-design.md`

## Global Constraints

- Hero values: surface `#F3EFE6`, hairline `#D8D3C8`, panel `#FAF7F0`, ink `#0E1014`, secondary `#57534E`, red `#E5483F` / fill `#E5483F18`, green `#1F9D55` / fill `#1F9D5518`, amber `#F2B544`; radius 2–4px; bottom border 2px `#0E1014`; min-height 92vh desktop.
- Fonts: Bricolage Grotesque 700 display (-0.035em), Plus Jakarta Sans 400/500 body, JetBrains Mono for labels/metrics/diff tokens, Noto Sans Devanagari for Hindi; Inter never used inside `.hero-editorial`.
- Specimen order: `mut-g1-0` (`01 SSML + TAGS`), `mut-g2-28` (`02 HINGLISH + RUPEE`), `mut-g2-33` (`03 MARKDOWN + HTML`). No hardcoded specimen text, transcripts or latency.
- All new CSS selectors live under `.hero-editorial`; no `:root` edits; lab pages untouched.
- No em dashes in new hero copy. Gates before done: `npm test` (219 + new tests), `npm run typecheck`, `npm run check:secrets`, `npm run web:build`.

## Review Focus

- Annotation overlap for adjacent trap hunks (`mut-g2-33`) on desktop; compact tag strip on <640px.
- 390px phone: no horizontal page overflow; tabs/toggle/specimen/transcript/deck all fit; Devanagari transcript renders cleanly.
- Switching tab or RAW/SHIELDED while playing must never keep the old clip audible or overlap two tracks.
- `chaos.json` unavailable: no crash, no fabricated ledger numbers, console explains itself.
- `#demo`/`#fixes`/`#modes` anchors scroll instead of showing "Not found"; `#/chaos` and `#/board` dark styling unchanged.

---

### Task 1: Pure hero data, diff, ledger and route helper

**Files:**
- Create: `web/src/lib/hero-data.ts`
- Create: `web/src/lib/route.ts`
- Test: `web/src/lib/hero-data.test.ts`, `web/src/lib/route.test.ts`

**Interfaces:**
- Produces: `HERO_SPECIMENS: { nodeId: string; tab: string; trap: string }[]`; `selectHeroSpecimens(chaos: ChaosPublic | null): HeroSpecimen[]`; `buildDiff(raw: string, shielded: string, applied: AppliedRule[]): HeroDiff`; `heroLedger(chaos: ChaosPublic | null, languageCount: number): HeroLedger`; `shieldReadout(ms: number | null): string`; `routeFromHash(hash: string): string`.
- `HeroSpecimen = { nodeId; tab; trap; raw; shielded; before: HeroClip; after: HeroClip; ruleIds: string[] }`, `HeroClip = { audioFile; peaks: number[]; durationSec; leadingSilenceSec; transcript; lang; wer: number | null }`.
- `HeroDiff = { parts: DiffPart[]; labels: string[] }`, `DiffPart = { kind: "same" | "trap"; raw: string; clean: string; ruleIds: string[]; annotation: string | null }`.
- `HeroLedger = { traps: number | null; breaks: number | null; languages: number; runtimeLabel: string | null; runtimeMaxMs: number | null }`.

- [ ] **Step 1: Write failing tests** in `web/src/lib/hero-data.test.ts` (real `web/public/data/chaos.json` loaded with `node:fs` for integration, minimal fixtures cast to `ChaosPublic` for edge cases) and `web/src/lib/route.test.ts`:
  - real data selects `[mut-g1-0, mut-g2-28, mut-g2-33]` with tabs `01 SSML + TAGS`, `02 HINGLISH + RUPEE`, `03 MARKDOWN + HTML`; all 6 MP3s exist; `before/after` WER are `4→0`, `3.75→1`, `5.833…→0`; `mut-g2-28` after transcript is Devanagari; `raw` matches the chaos node text; `shielded` matches `immunized[].shielded`.
  - `heroLedger(realChaos, 11)` → `traps 54`, `breaks 25`, `languages 11`, `runtimeLabel "<1MS"`, `runtimeMaxMs ≈ 0.862`; fixture with max elapsed 2.5 → `"2.5MS"`; `null` chaos → null metrics, languages passed through.
  - `buildDiff` preserves text (`parts.map(p => p.raw).join("") === raw`, same for clean) and flags `mut-g1-0` with `SPOKEN LITERALLY`, `mut-g2-28` with `SPOKEN LITERALLY` + `DIGIT DRIFT`, `mut-g2-33` with `MARKUP LEAK` + `TAG LEAK`; only the first trap of a group holds an annotation; synthetic adjacent/far trap case.
  - `shieldReadout(0.384) === "0.38ms · 0 LLM calls · REST-ready"`, `shieldReadout(null)` starts with `…`.
  - `routeFromHash`: `#/` → `""`, `#demo`/`#fixes`/`#modes` → `""`, `#/chaos` → `"chaos"`, `#/board` → `"board"`, `#/nope` → `"nope"`.

- [ ] **Step 2: Run tests, verify they fail** — `npx vitest run web/src/lib/hero-data.test.ts web/src/lib/route.test.ts`; expected module-not-found.

- [ ] **Step 3: Implement** `hero-data.ts`:
  - Tokeniser `/<[^>]+>|\s+|[^\s<]+|</g`, LCS table, hunk walk; merge hunks separated only by whitespace; map each hunk to applied rules by reverse-scan (rule's `before` contains trimmed raw and not trimmed clean, or `after` contains trimmed clean and not trimmed raw; whitespace-only hunks map to `collapse-spaces` if applied); labels per rule id: `ssml-break`/`strip-escaped-quotes` → `SPOKEN LITERALLY`, `inr-amounts` → `DIGIT DRIFT`, markdown rules → `MARKUP LEAK`, `strip-html` → `TAG LEAK`, `collapse-spaces` → `EXTRA SPACES`, `strip-code-fences`/`strip-markdown-links`/`decode-html-entities`/`strip-invisible` → `TAG LEAK`/`LINK TRAP`/`MARKUP LEAK`/`HIDDEN CHAR`, fallback `TRAP`; group hunks whose separating same-text gap is ≤ 20 chars; annotation on first trap of a group = unique labels joined by ` · `; `labels` = unique group labels in order.
  - `selectHeroSpecimens` maps `HERO_SPECIMENS` in order, skipping missing entries; `raw = node?.text ?? applied[0]?.before ?? shielded`; clips from `before.result` / `after.result` metrics (`leadingSilenceSec ?? 0`, `durationSec`, `transcript ?? ""`, `detectedLanguage ?? "en-IN"`, `wer ?? null`).
  - `heroLedger`: `runtimeMaxMs = max(finite immunized[].elapsedMs)`; label `"<1MS"` if `< 1`, else `${max.toFixed(1)}MS`; null when none.
  - `routeFromHash`: return `""` for `"#demo"`, `"#fixes"`, `"#modes"`; otherwise existing `(hash || "#/").replace(/^#\/?/, "")`.
  - `shieldReadout(ms)`: `ms == null ? "… · 0 LLM calls · REST-ready" : `${ms.toFixed(2)}ms · 0 LLM calls · REST-ready``.

- [ ] **Step 4: Run the two test files, expect PASS.**

- [ ] **Step 5: Commit** (`feat(hero): hero specimen data, diff, ledger and route helper`).

### Task 2: Hero component, styling, wiring, fonts

**Files:**
- Create: `web/src/components/HeroEditorial.tsx`
- Create: `web/src/hero.css`
- Modify: `web/src/pages/Home.tsx`, `web/src/consumer.css`, `web/src/App.tsx`, `web/src/main.tsx`, `web/index.html`

**Interfaces:**
- Consumes Task 1 exports, `runShield` (`web/src/lib/shield-client.ts`), `loadChaos`/`loadShieldRules`/`audioUrl` (`web/src/lib/data.ts`), `LANGUAGES` (`web/src/lib/modes.ts`), `fmtTime` (local copy in hero).
- Produces: `HeroEditorial({ reduce }: { reduce: boolean })` rendered by `Home` at the top of `.cv-app`.

- [ ] **Step 1: `HeroEditorial.tsx`** — load `chaos.json` (`undefined` = loading, `null` = failed). Top bar: wordmark `<a href="#/">ChaosVoice</a>`, nav (Try it → `#demo`, What it fixes → `#fixes`, Modes → `#modes`, For developers → `#/chaos`), spec tag `${runtimeLabel ?? "…"} SHIELD · ${languages} LANGS · 0 LLM CALLS`. In-page anchors call `preventDefault()` + `scrollIntoView({ behavior: reduce ? "auto" : "smooth" })`. Left: index, H1, subtitle, CTAs (primary ink button with amber square → scroll to `#demo`; underline link `Inspect ${traps ?? "…"} traps` → `#/chaos`), 4-cell ledger from `heroLedger`. Right: console with tabs (`role=tablist`, arrow keys), `[ RAW ]` / `[ SHIELDED ]` toggle (`aria-pressed`), specimen paragraph from `buildDiff` (red traps + annotation above first trap of each group in RAW; green replacements in SHIELDED; mobile tag strip with `labels`), transcript block (`SAARAS TRANSCRIPT // RAW|SHIELDED`, transcript with `lang`, `WER a → b`), audio deck (`<audio>` per active clip, play/pause button, 60-bar waveform from real `peaks`, played bars by progress, amber leading-silence overlay only in RAW when `leadingSilenceSec > 0`, `role=slider`/range seek input, `m:ss / m:ss`), readout `shieldReadout(measuredMs)` where `measuredMs` is the average of 25 `runShield(raw, rules)` calls timed with `performance.now()` after one warm-up (measured once per specimen into a map); `title` notes the method. On tab/view change: if audio was playing, load the new clip and keep playing; otherwise reset to 0. Data-unavailable: console shows one message and no tabs/audio; ledger values show `—`.
- [ ] **Step 2: `hero.css`** — every rule scoped under `.hero-editorial` (tokens on `.hero-editorial`), hairline paper grid, top bar, 45/55 split with full-height 1px divider, left typography/CTA/ledger, console/tabs/toggle, annotated specimen (desktop line-height ≥ 2.4, annotation above trap; <640px annotations hidden, compact tag strip shown), transcript, audio deck, 2px ink bottom border, hover border/colour only + `active { transform: translateY(1px) }`, breakpoints at 900px (stack) and 640px (phone), reduced-motion respected. No shadows, no gradients except the 1px grid lines.
- [ ] **Step 3: wire Home/App/fonts** — `Home.tsx` removes old hero JSX, orb/motion-hero imports and `canUseWebGL`; renders `<HeroEditorial reduce={Boolean(reduce)} />`; delete old hero-only rules from `consumer.css`; `App.tsx` uses `routeFromHash`; `main.tsx` imports `hero.css` after `consumer.css`; `web/index.html` font link adds `Bricolage+Grotesque:opsz,wght@12..96,700`, `JetBrains+Mono:wght@400;500;600;700`, `Plus+Jakarta+Sans:wght@400;500;600;700` and keeps `Noto+Sans+Devanagari`.
- [ ] **Step 4: gates** — `npm test` (all pass, new files included), `npm run typecheck`, `npm run web:build`.

- [ ] **Step 5: Commit** (`feat(hero): Swiss print-editorial hero with live audio diff console`).

### Task 3: Visual + interaction verification, docs, ship

**Files:**
- Modify: `README.md`, `AGENTS.md`, `.superpowers/sdd/2026-12-26-cowork/progress.md` (local ledger)

- [ ] **Step 1:** local `npm start`; Playwright at 1280×800, 1440×900 and 390×844: screenshots of hero (default RAW, SHIELDED, tabs 02/03), check no console errors, no horizontal overflow at 390, annotation overlap/clipping visually, tab/toggle switching, play both clips, seek, click "Test a prompt" → `#demo` in view with URL hash not breaking the page, click "Inspect N traps" → `#/chaos` dark page unchanged, nav links `#fixes`/`#modes` scroll and stay on Home, `#/chaos` + `#/board` screenshots unchanged styling.
- [ ] **Step 2:** verify dynamic values: ledger 54/25/11/<1MS, tabs, transcripts (including Devanagari), measured ms non-hardcoded, MP3 network 200s.
- [ ] **Step 3:** update README/AGENTS hero descriptions; run `npm test`, `npm run typecheck`, `npm run check:secrets` (must print `clean`), `npm run web:build`; commit + push `main`; wait CI + Deploy green; confirm `railway status` shows `chaosvoice`; `railway up -c -y`; verify live Railway + GitHub Pages mirror with `?v=<timestamp>`.
