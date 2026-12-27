# Cowork in ChaosVoice — design

**Date:** 2026-12-26 · **Status:** shipped 2026-12-27 (skill, evidence pack, verifier, CLI, export, Ecosystem card, docs, real Cowork run published: verdict `ship-with-caveats`, 6/6 claims backed, 28/28 claim figures backed, 0 mismatches, 0 uncited) · builder-check fixes folded in — plan: `docs/superpowers/plans/2026-12-26-cowork.md`
**Why now:** the hackathon product list has a **Cowork** checkbox ("Build and deploy AI agents for real work") and the repo scanner verifies products from GitHub. Cowork is now open on the user's Indus account, so it has to be real usage, not a ticked box.

## Intent

Add **Indus Cowork** as the eleventh Sarvam product ChaosVoice really uses: a **release-readiness analyst** teammate, not a logo. Cowork receives ChaosVoice's real run evidence, drafts a ship / no-ship brief with a fact citation on every claim, and ChaosVoice publishes Cowork's answer **verbatim** next to a deterministic verifier that checks every cited fact against the evidence the teammate was given.

Success looks like: a Cowork skill `chaosvoice-release-readiness` exists in Indus Cowork (instructions committed in the repo); one real Cowork task was run against the committed evidence pack; `npm run cowork` verifies that run and writes `out/cowork/latest.json`; `npm run export:site` publishes `web/public/data/cowork.json`; the Ecosystem tab shows a **Cowork — Release Readiness** card (verdict, claims with citation-check chips, risks, next actions, verbatim brief); README and the submission checklist list Cowork (11 products). All gates stay green.

## Goals

- Real Cowork usage that a judge can audit: the skill text, the exact evidence pack Cowork saw, the task prompt and Cowork's verbatim answer are all committed under `cowork/`.
- The teammate adds something ChaosVoice does not already have: a second, *tool-using* reviewer that reads a whole evidence pack, decides, and must cite facts. (The Token Factory critic reviews immunized fixes only; Cowork reviews the whole release state.)
- Deterministic, unit-tested verification of Cowork's citations — the same honesty bar as the rest of the project ("every number comes from a real run").
- Reproducible: `npm run cowork` can re-verify the committed run any time; nothing depends on a live Cowork session to rebuild the site.
- No new API keys, no new dependencies, no telemetry.

## Non-goals

- Driving Cowork from code: Indus Cowork has no public developer API (docs/sitemap/llms.txt do not list it; `/indus` is behind the Indus login). The run is a dashboard task performed by the human; the repo verifies and publishes it.
- Scheduled or connector-driven live teammate (approach B) — revisit only if time allows after A ships.
- Building Custom APIs, Connectors or Knowledge-base automation beyond what the first real run needs.
- Replacing the Token Factory critic or changing any run data.

## Anti-goals

- Hand-writing or editing the "Cowork brief" ourselves. The `brief.md` in the run directory is Cowork's output, copied verbatim (a human may trim nothing; if a run is malformed, re-run it).
- Publishing a brief whose citations fail verification without showing the failure.
- Any prompt, evidence pack, brief or JSON containing the early-access model ID, preview host or an API key. The evidence pack is built only from public data files, and `export:site` runs `assertPublicSafe` on the exported run.

## Constraints

- Cowork is invite-only and dashboard-run (`https://indus.sarvam.ai/indus`): New chat, Skills, Agents, Projects, Artifacts, Scheduled tasks, Knowledge base, Connectors, Custom APIs. Exact skill/knowledge-base UI affordances to be confirmed on the first run; the spec only assumes "create a skill (paste instructions)" and "give the chat a file or knowledge-base entry".
- Confidentiality: the skill text, evidence pack and brief say only **"Sarvam's latest TTS model"**; the pack never contains `TTS_MODEL` / `PREVIEW_HOST` / keys.
- Repo data flow: repo inputs → script writes `out/` (gitignored) → `export:site` → `web/public/` → `web:build` → commit + push `main`.
- Deadline: 12 AM IST Dec 30, 2026.

## Approaches (chosen: A)

| | Approach | What it does | Why / why not |
|---|---|---|---|
| **A** | **Committed skill + real artifact** (picked) | Cowork skill + evidence pack in repo; human runs one Cowork task; brief committed verbatim; `npm run cowork` verifies citations; Ecosystem card | Auditable, reproducible, honest, no dependency on an API that does not exist. Mirrors how Voice Agents shipped. |
| B | Live scheduled teammate | Cowork Scheduled task / Connector re-runs the analyst on a cadence | Strongest "teammate" story, but connector availability and scheduling are unknown and not judge-reproducible. Stretch on top of A only. |
| C | Custom API tool in Cowork | Cowork Custom API calls a hosted ChaosVoice endpoint | No backend to host (static site + local Express); would be fake plumbing. Rejected. |

## Design

### 1. Skill — `cowork/skill/SKILL.md` (source of truth, pasted into Cowork → Skills)

- **Name:** `chaosvoice-release-readiness`
- **Description:** "Review ChaosVoice's release evidence and write a ship / no-ship brief where every claim cites the evidence pack's fact keys."
- **Instructions (committed verbatim):**
  - Role: release-readiness analyst for ChaosVoice (autonomous red-teaming fuzzer + deterministic preflight shield for Sarvam's latest TTS model).
  - Input: the ChaosVoice release evidence pack (facts of the form `` `key` = value ``, grouped by source file).
  - Task: decide `ship` / `ship-with-caveats` / `hold` and write a short brief a maintainer can act on: what ships, what does not, what would change the verdict.
  - **Citation rule:** every figure and factual assertion must cite fact keys from the pack; never introduce a number that is not in the cited facts. Cite by key, not by page or paragraph.
  - Honesty rules: if the evidence does not settle something, say so under `gaps`; never claim a fix reached its target unless the cited facts show it; never treat judge-`not graded` behaviours as passes; disagreements with the Token Factory critic's verdict are allowed but must be argued from facts.
  - Confidentiality: call the early-access model only "Sarvam's latest TTS model"; never guess or invent a model name or ID; Bulbul v4 Flash is the public baseline and may be named.
  - **Output contract:** the reply is two parts — (1) a prose brief in Markdown (Verdict, What ships, What does not, Open risks, What would change the verdict, Gaps) and (2) a final fenced `json` block with exactly this shape:
    ```json
    {
      "verdict": "ship | ship-with-caveats | hold",
      "headline": "one sentence",
      "claims": [{ "claim": "…", "facts": ["critic.run.breaks", "chaos.summary.breaks"] }],
      "risks": ["…"],
      "nextActions": ["…"],
      "gaps": ["…"]
    }
    ```
    followed by the key list (`critic.*`, `fixes.*`, `chaos.*`, `breakBoard.*`, `baseline.*`, `multilingual.*`, `voiceAgent.*`, `shield.*`).
  - **4–6 claims**, each one sentence, each citing the exact fact keys it rests on (copied from the pack, including derived keys like `fixes[mut-g2-27].delta` when quoting a difference); a digit written in a claim must come from a cited fact; number words are allowed in prose. No Markdown inside JSON values.

### 2. Evidence pack + fact registry — `runner/cowork.ts` (`buildEvidencePack`)

A pure function over the committed public data (`web/public/data/*.json`) producing Markdown where every fact is one line: `` - `key` = value `` under a `## <file>` heading. That Markdown is both what Cowork reads and the fact registry the verifier checks against (parsed back with `parseEvidenceFacts`).

Fact groups and keys — **v1 is cut to decision drivers only** (run, board/baseline totals, critic verdict/counts, immunized fixes, multilingual, voice agent, shield rule counts). Values come from the real data; every key carries a *stored* or *derived* tag so the pack never pretends a computed count is a recorded field.

| Group | Keys (v1) | Stored / derived |
|---|---|---|
| `critic.*` (critic.json) | `verdict`, `model`, `summary`, `run.total`, `run.breaks`, `run.maxScore`, `run.generations`, `baseline.pass`, `.warn`, `.fail`, `.total` | stored |
| | `fixes.count` (array length), `fixes.ship`, `fixes.revise` (counts of `report.fixes[].verdict`), `fixes[<nodeId>].verdict` | count derived · per-fix stored |
| | `strengths[i]`, `risks[i]` (text) | stored |
| `fixes.*` (chaos.immunized) | `count` (derived), `target` = 30 (**policy constant**, "the target the project set", not a recorded field) | derived / policy |
| | `reachedTarget` (`after.score <= target`), `missedTarget` (`after.score > target`) | derived |
| | `[<nodeId>].before`, `.after` (scores), `.delta` (`before - after`), `.coveredBy` | stored · delta derived |
| `chaos.*` (chaos.json) | `runId`, `summary.total`, `summary.breaks`, `summary.maxScore` | stored |
| `breakBoard.*` (break-board.json) | `total`, `pass`, `warn`, `fail` | stored |
| `baseline.*` (baseline.json) | `model`, `summary.total`, `summary.pass`, `summary.warn`, `summary.fail` | stored |
| `multilingual.*` (multilingual.json) | `total` (items length, derived), `ok` (items with `ok: true`, derived), `failed` (derived), `items[<code>].ok` | mixed |
| `voiceAgent.*` (voice-agent.json) | `agent`, `appVersion`, `runId`, `totals.*` (`cases/passed/failed/behaviorsTotal/behaviorsGraded/behaviorsPassed/behaviorsFailed/behaviorsNotGraded` — all stored), `cases[<i>].name`, `cases[<i>].passed` (boolean in the real schema; array index is the key, name is a value fact) | stored |
| `shield.*` (rule files) | `rules.count`, `autoRules.count` | derived |

- **Dropped from v1** (builder-check cut): per-fix critic reasons, `.applied`, `rules.ids`, `byDimension.*`, latency/peaks, `byGeneration.*`.
- Key uniqueness is asserted at build time (duplicate keys → throw). Namespaces are explicit: `critic.fixes[…]` (critic's per-fix verdict) vs `fixes[…]` (before/after scores) never collide.
- Pack layout: short header ("ChaosVoice release evidence pack · snapshot of web/public/data · cite facts by key"), then `## <source file>` headings and one `` - `key` = value `` line per fact (strings quoted), then a footer: what the evidence is not (no future runs, no unpublished data, no judgement calls — the verdict is Cowork's).
- **Evidence hash:** `evidenceHash(facts)` = sha256 over the sorted `key=value\n` lines (timestamp/header excluded), so the same data always hashes the same. `meta.json` records it; `npm run cowork` refuses a run whose `evidence.md` does not hash to `meta.json`'s value, and marks the exported run `stale: true` when the current pack's hash differs from the run's.
- `scripts/cowork.ts -- bundle` writes `out/cowork/evidence.md` and prints fact count, bytes and hash.

### 3. Run record — `cowork/runs/<YYYY-MM-DD>/`

Committed per real run, verbatim:

- `brief.md` — Cowork's full answer (prose + JSON block), exactly as returned.
- `evidence.md` — the pack the teammate was given (identical to `out/cowork/evidence.md` at run time).
- `meta.json` — `{ "skill": "chaosvoice-release-readiness", "agent": "<Cowork agent/skill label as shown in the UI>", "task": "<exact task prompt sent — equal to cowork/task.md>", "runAt": "<ISO timestamp with zone when run>", "evidenceSha256": "<hash of evidence.md facts>" }` — only fields actually known; no invented task URLs, run ids, workspace ids or account emails.

`cowork/task.md` holds the exact task prompt the human pastes into Cowork: "Using the attached ChaosVoice release evidence pack, produce the release-readiness brief exactly as your skill specifies." plus the attach reminder.

`brief.md` is the **raw full answer** (prose + fenced JSON block), copied verbatim — re-run Cowork if it is malformed, never patch it. `rawBrief` in the exported JSON is this whole text; `prose` (the part before the JSON fence) is derived for display only. Integrity of committed text files (`brief.md`, `evidence.md`, `SKILL.md`) is covered by `npm run check:secrets` (tracked files + full history); `assertPublicSafe` covers the exported JSON.

### 4. Verifier — `runner/cowork.ts` (`parseCoworkBrief`, `verifyCoworkBrief`, `buildCoworkRun`)

- **`parseCoworkBrief(markdown)`**: finds the last fenced ```json block that has `verdict` and `claims`, validates the shape — `verdict` ∈ `ship | ship-with-caveats | hold`, `headline` non-empty string, `claims` non-empty array of `{ claim: string, facts: string[] }`, `risks` / `nextActions` / `gaps` arrays of strings (missing → `[]`). Throws with a readable message when anything is off. Returns `{ verdict, headline, claims, risks, nextActions, gaps, rawBrief: markdown, prose }` where `prose` is the text before the JSON fence.
- **`verifyCoworkBrief(parsed, evidenceMarkdown)`**: registry = `parseEvidenceFacts(evidenceMarkdown)` → each fact `{ key, value, kind: "stored" | "derived" | "policy" }`. For each claim:
  - `unknownFacts` = cited keys not in the registry;
  - `figures` = number tokens in the claim text (regex `\d[\d,]*(?:\.\d+)?`, commas stripped, canonicalized via `Number` → `String`). Before scanning, identifier tokens are stripped because their digits are names, not quantities: bracketed keys (`fixes[mut-g2-27].after`), letter-led identifier tokens with a separator (`mut-g2-27`, `gpt-4o`, `deepseekv4.1-flash-1214`) and ISO dates (`2026-12-27`). Plain numbers, grouped/decimal figures and hyphenated quantities (`10-target`, `10-language`) are still scanned. **Number words are not scanned** — documented limit (amended 2026-12-27 after the first real run: the original tokenizer flagged the case ids `mut-g2-27` / `mut-g2-28` as unbacked figures `27, 28`);
  - `unbackedFigures` = figures not found in the numeric values of the **cited** facts. Only **numeric-kind** facts back figures (a `stored`/`derived` fact whose value is a number — never free text such as `critic.summary`, `critic.model`, run ids or rule lists), so multi-digit prose cannot rubber-stamp a wrong number. Comparisons are exact on canonical values (`30` ≠ `300`; `70` ≠ `7`);
  - `status` precedence: **`uncited`** if `facts` is empty (its figures are all listed as unbacked but it is never counted as resolved) → **`mismatch`** if `unknownFacts` or `unbackedFigures` is non-empty → **`backed`** otherwise (every cited key exists and every number token in the claim is backed by one of the cited facts).
  - `backed` is deliberately not called "verified": the check verifies **citations**, not that the analyst's judgement is right; a digit-free claim with valid keys is `backed` (its citation resolves, its prose is not fact-checked). Headline / risks / gaps are Cowork's judgement and are shown as such, not checked.
- **`CoworkRun`** (exported type, also `web/public/data/cowork.json`): `{ skill, agent, task, runAt, verdict, headline, claims: [{ claim, facts, figures, unknownFacts, unbackedFigures, status }], risks, nextActions, gaps, checks: { claims, backed, mismatch, uncited, figures, figuresBacked }, evidenceSha256, stale, rawBrief, note }`.
- `latest` selection: lexicographically greatest directory under `cowork/runs/`; `-- --run <dir>` overrides. Git does not preserve mtimes, so mtime is never consulted.
- `stale`: set at export time — `true` when the current pack's `evidenceHash` differs from the run's `evidenceSha256` (re-run Cowork to refresh); the UI shows it as a warning chip.
- `note` explains the provenance in one or two sentences, including that the verdict, risks and gaps are Cowork's judgement on the dated evidence snapshot (Indus Cowork, invite-only, skill + pack + verbatim brief committed under `cowork/`, citation check re-run by `npm run cowork`).

### 5. CLI — `scripts/cowork.ts` + `npm run cowork`

- `npm run cowork -- bundle` → build pack from `web/public/data`, write `out/cowork/evidence.md`.
- `npm run cowork` (or `-- --run cowork/runs/<id>`) → picks the latest run dir, reads `meta.json` / `evidence.md` / `brief.md`, parses + verifies, writes `out/cowork/latest.json`, prints verdict, claim statuses and check totals. Exits non-zero on parse/read errors; mismatches are printed and published as found.
- No env values needed; no network.

### 6. Export + UI

- **`scripts/export-site.ts`:** new block — if `out/cowork/latest.json` exists, `assertPublicSafe` + write `web/public/data/cowork.json`; otherwise keep the committed file (same pattern as the other Ecosystem passes).
- **`web/src/lib/data.ts`:** `export type CoworkPublic = CoworkRun` + `loadCowork()`.
- **`web/src/pages/Ecosystem.tsx`:** `PRODUCTS` gains `"Cowork"` (11 badges); hero lede mentions Cowork; new section **"Cowork — Release Readiness"** after Voice Agents:
  - lede: the eleventh product is a teammate that does the release review; an Indus Cowork skill reads the same public evidence pack and writes the ship / no-ship brief; every claim cites fact keys, and ChaosVoice re-checks each citation before publishing; the answer is shown verbatim.
  - label the block **"Cowork's judgement on the <date> evidence snapshot"** with a `stale` warning chip when true.
  - stats: verdict chip (`ship` → pass, `ship-with-caveats` → warn, `hold` → fail) + headline; **"citations backed"** `backed/claims`; **"claim figures backed"** `figuresBacked/figures`; mismatches count (0 = pass, >0 = fail); open risks count. Never the word "verified".
  - claims table: claim · cited fact keys (monospace chips, first 3 + “+n more”) · citation-check chip (`backed` / `mismatch` / `uncited`) with unknown keys / unbacked figures listed on mismatch. (Fact kinds stored/derived/policy are tagged in the evidence pack itself, not repeated on the card.)
  - two-column lists: Open risks · Next actions (and Gaps when non-empty).
  - `<details>` "Verbatim Cowork brief" → `<pre>` of `rawBrief` (React-escaped, wrapped, scrollable).
  - meta line: skill · agent · run date · evidence snapshot hash (short); footnote `note`.
  - Styling follows existing Ecosystem cards/chips; no new dependency.
- **`web/src/styles.css`:** only small additions if the existing eco classes cannot express the claims table.

### 7. Docs, tests, config

- `docs/cowork.md`: what Indus Cowork is and how it was used (skill text, task prompt, evidence pack, where the pack came from), the run record, the citation check and its limits, latest run result table, how to re-run (`bundle` → Cowork task → save `brief.md` + `meta.json` → `npm run cowork` → `export:site` → `web:build`).
- `README.md`: products table row for Cowork (real result), Ecosystem section line, Quick start (`npm run cowork`), repo layout rows for `cowork/`, counts 10 → 11 products.
- `docs/submission-checklist.md`: products list 11 incl. Cowork (with `runner/cowork.ts`, `docs/cowork.md`, `cowork/`); tick Cowork on the next update; hero shows 11 products.
- `AGENTS.md`: product list + commands (`npm run cowork`), where things live (`cowork/`, `runner/cowork.ts`), gotcha (Cowork is dashboard-run; brief is verbatim; never hand-edit it), test count updated.
- `HANDOFF.md` (local): state row, remaining human steps.
- `.env.example`: unchanged (no Cowork keys).
- Tests `tests/cowork.test.ts` (no network, written against fixtures before the real run exists): evidence pack contains the expected keys/values for the committed data, keys unique, round-trips through `parseEvidenceFacts`, derived facts (`fixes.reachedTarget` = 3, `fixes.missedTarget` = 2, `critic.fixes.ship` = 3) match the data, `evidenceHash` is stable across rebuilds; `parseCoworkBrief` valid / missing block / bad verdict / empty claims; verifier: backed / unknown key → mismatch / unbacked figure → mismatch / **empty facts with digits → uncited (not backed)** / digit-free claim with valid key → backed / prose-only number cannot back a figure; `evidenceSha256` mismatch → throws; `cowork/skill/SKILL.md` exists and contains the output contract + confidentiality rule; committed-run test added once the real run lands (parses, ≥1 `backed` claim, `rawBrief` contains the fenced block).

### 8. Verification

- `npm test`, `npm run typecheck`, `npm run check:secrets`, `npm run web:build`.
- Real: `npm run cowork -- bundle` → human runs the Cowork task → `npm run cowork` → `export:site` (restore unrelated `web/public/data/*` files rewritten from stale `out/`) → commit + push `main` → Deploy green → live Ecosystem check with `?v=<timestamp>` at 1440×900 and 390×844.
- Grep exported `cowork.json` for secrets via `assertPublicSafe` + `check:secrets`.

## What was left for the human (done 2026-12-27)

1. ~~In Cowork → **Skills**: create skill `chaosvoice-release-readiness`~~ — done in the Skills UI (card "By you", Engineering); the real UI is Skills → New Skill with Name, Description and Instructions fields.
2. ~~`npm run cowork -- bundle` → attach `out/cowork/evidence.md` to a new Cowork chat~~ — done; attached as `evidence.md` in chat `01MAV8Y69FQWWCEGZKZVK8V12V`.
3. ~~Send the task prompt from `cowork/task.md`; save the whole answer verbatim~~ — done; reply saved in `cowork/runs/2026-12-27/brief.md`, `meta.json` written with the reported chat title / time, verified and published. The human still has to tick **Cowork** on the leaderboard update form (11 products).

## Builder-check changes folded in (2026-12-26)

- `rawBrief` = the whole `brief.md`; `prose` derived separately (the card shows the whole thing verbatim).
- Voice-agent schema corrected: cases carry `passed` (boolean), keys are indexed (`voiceAgent.cases[<i>].passed`), not named with spaces; derived/policy facts (`fixes.target`, `reachedTarget`, `missedTarget`, `critic.fixes.count/ship/revise`, `multilingual.total/ok/failed`, `fixes.*.delta`) are tagged as such in the pack.
- Fact list cut to decision drivers (dropped per-fix critic reasons, `.applied`, `rules.ids`, `byDimension.*`, latency, `byGeneration.*`).
- Verifier: statuses `backed` / `mismatch` / `uncited` with uncited first; only numeric-kind facts back figures; canonical numeric comparison; number words not scanned (documented limit); label is "citation check", never "verified".
- Evidence pack bound by `evidenceSha256` in `meta.json`; run rejected if `evidence.md` does not hash to it; exported run carries `stale` when current data's pack hash differs.
- `latest` run chosen lexicographically (never mtime); `--run <dir>` overrides.

## Risks

- **Cowork ignores the output contract** (no JSON block, wrong verdict word, missing citations): the parser fails loudly; tighten the skill wording and re-run. Never patch the brief by hand.
- **Citations with figures not in the cited facts** (e.g. arithmetic the analyst did itself, like a delta): the pack exposes derived facts (`fixes.*.delta`, counts) so the analyst can cite them; anything genuinely unbacked is published as `mismatch`, not hidden.
- **UI mismatch** (Skills may not accept free-text instructions, or knowledge-base upload may be unavailable): fall back to an Agents entry or pasting the pack into the chat; record what was actually done in `meta.json` and `docs/cowork.md`.
- **Stale evidence:** the run's `evidence.md` is frozen; if public data changes, the card's note and `docs/cowork.md` say which snapshot the brief was written against; re-run Cowork to refresh.
- **Confidentiality:** the pack is built from committed public data only and `assertPublicSafe` gates the export.

## Implementation notes (filled 2026-12-27)

**Shipped vs the draft**

- `runner/cowork.ts`: `buildEvidencePack` (100 facts from the 8 committed public data files; stored / derived / policy tags), `parseEvidenceFacts`, `evidenceHash` (sha256 over sorted `key=value` lines, timestamp excluded), `parseCoworkBrief` (last valid fenced `json` block wins; CRLF/trailing-space tolerant), `verifyCoworkBrief` (`backed` / `mismatch` / `uncited`, uncited first; numeric facts only back number tokens; canonical comparison of `1,50,000` → `150000`, `30.0` → `30`; number words not scanned; identifier tokens such as `mut-g2-27`, bracketed keys and ISO dates stripped before scanning, hyphenated quantities like `10-target` still scanned), `buildCoworkRun` (hash check against `meta.json`, `stale` flag, `note`), `loadCoworkSourceData`.
- `scripts/cowork.ts` + `package.json` `"cowork"`: `npm run cowork -- bundle` → `out/cowork/evidence.md` (100 facts · 6050 bytes · sha256 `6225e1075380c70bb9507a3f2ce27674884c233d42cb04d1c1a7c26f156d92a2` on 2026-12-27); `npm run cowork` / `-- --run <dir>` verifies the lexicographically latest `cowork/runs/<date>/` → `out/cowork/latest.json`; readable errors (`no run directories…`, missing file, hash mismatch) with exit 1, mismatches published as found with exit 0.
- `cowork/skill/SKILL.md` (skill `chaosvoice-release-readiness`: role, citation rules, honesty rules, confidentiality line, 4–6 claims, two-part output contract with one fenced `json` block) and `cowork/task.md` (verbatim prompt).
- `scripts/export-site.ts` block + `web/src/lib/data.ts` (`CoworkPublic`, `loadCowork`) + `web/src/pages/Ecosystem.tsx`: `PRODUCTS` 10 → 11 (`Cowork`), hero lede, "Cowork — Release Readiness" section after Voice Agents (verdict chip + headline, four stats — citations backed, claim figures backed, citation mismatches, uncited claims — claims table with cited keys and citation-check chip, risks / next actions / gaps lists, `<details>` verbatim brief, meta line with short snapshot hash, `note` footnote, stale chip).
- Differences from the draft: the §6 "open risks count" stat was replaced by an "uncited claims" stat (risks are listed in full just below); `prose` is derived for display only and not exported (`rawBrief` carries the whole reply verbatim); the card's `<pre>` reuses the existing wrapped `.eco-pre` style — no CSS changes were needed.
- Tests: `tests/cowork.test.ts` — 25 tests (evidence pack + kinds + duplicate key + round-trip + stable hash; parser happy path / multiple fences / CRLF / defaults / contract rejections / empty `facts` allowed; verifier backed / wrong-key figure / unknown key / grouped + decimal figures / uncited / text fact cannot back a figure / digit-free claim / identifier digits not scanned / plain figures still scanned beside identifiers; `buildCoworkRun` provenance + stale + hash refusal + empty pack; skill/task contract test; committed-run test for `cowork/runs/2026-12-27/`). Full suite 219 tests, 23 files.
- Docs: `docs/cowork.md`, README (ecosystem line, metrics row, products table row, Ecosystem subsection, quick start, repo layout, Latest run, Built with, tests 172 → 197), `docs/submission-checklist.md` (11 products, tick Voice Agents + Cowork, hero 11 products), `AGENTS.md`, local `HANDOFF.md`. Later polish commits: static `#/lab` page, `hasLocalApi()` + test, footer/hero GitHub + film links; Shield Playground real-break picker, Method proxy section, OG meta; shield built-in normalization (5 tests), `/api/metrics` proxy telemetry + Lab panel (3 + 1 tests), `docs/landscape.md`; consumer app at `#/` (mode chooser, 11 languages, `/api/read` on Railway, 9 curated clips, Mitthu 3D/SVG, Framer Motion, PWA), lab under "For developers" (207 → 219 tests, 21 → 23 files).

**Real run: published (2026-12-27)**

- Saved in `cowork/runs/2026-12-27/` (`brief.md` verbatim, `evidence.md` snapshot `6225e1075380…` = 100 facts, `meta.json` with chat title "ChaosVoice Release Readiness" as `agent`, `runAt` `2026-12-27T13:42:00+05:30`, task = the prompt sent incl. the `/chaosvoice-release-readiness` prefix). Chat `01MAV8Y69FQWWCEGZKZVK8V12V`, 1:42 pm IST.
- `npm run cowork`: verdict **`ship-with-caveats`**, headline *"Ship the shield with its three passing fixes and 15 rules, but hold mut-g2-27 and mut-g2-28 back until they reach the 30 target."*, **6/6 claims backed**, **28/28 claim figures backed**, 0 mismatches, 0 uncited, `stale: false` → `out/cowork/latest.json`.
- First pass (before the tokenizer fix) printed `4/6 claims backed · 30/36 figures backed · 2 mismatch` — claims 2 and 3 were flagged only because `mut-g2-27` / `mut-g2-28` contain the digits 27 / 28. Fixed in `extractFigures` (identifier tokens stripped; two regression tests added); `brief.md` untouched.
- `npm run export:site` printed `exported Cowork release brief: ship-with-caveats · 6/6 citations backed`; unrelated `web/public/**` changes restored; `web/public/data/cowork.json` committed; gated by `assertPublicSafe` (no `TTS_MODEL`, `PREVIEW_HOST` or key).
- Commits on `main`: `6867d8a` (pack), `82ff4f8` (parser + verifier), `42619fd` (skill, CLI, run builder), `031b2dd` (export + card), `4b1713c` (docs), plus the real-run commit.
- **Second run (2026-12-27, 18:20 IST):** after the 12-case Voice Agents run changed the evidence pack (112 facts, sha256 `fa64a890…`), Cowork was re-run and the reply saved verbatim in `cowork/runs/2026-12-27b/`. Verdict `ship-with-caveats`, **6/6 claims backed, 23/23 claim figures backed, 0 mismatches, 0 uncited**, `stale: false`. First pass flagged claim 3 with unbacked figure `4` (the digit in `Bulbul v4 Flash`); `extractFigures` now also strips letter-digit names (`v4`, `MP3`, `gpt4o`) — one regression test added (cowork tests 25 → 26; full suite 218 → 219 tests, 23 files). Brief untouched.
