# Indus Cowork — Release Readiness

The eleventh Sarvam product in the Ecosystem pass is an **Indus Cowork** teammate, not a model call:

- **What Cowork is:** Sarvam's invite-only agent workspace at `https://indus.sarvam.ai/indus` (Skills, Agents, Projects, Artifacts, Scheduled tasks, Knowledge base, Connectors, Custom APIs). It has **no public developer API** — the task is run in the dashboard by a human, and the repo verifies and publishes what Cowork returned.
- **Skill:** `chaosvoice-release-readiness`, committed at [`cowork/skill/SKILL.md`](../cowork/skill/SKILL.md) and created in Cowork → **Skills** from that file. It makes Cowork the release-readiness analyst: read the evidence pack, write a ship / no-ship brief, cite fact keys for every claim.
- **Task prompt:** [`cowork/task.md`](../cowork/task.md) — the exact prompt pasted into the Cowork chat with the evidence pack attached.
- **Evidence pack:** built by `npm run cowork -- bundle` from the eight committed public data files in `web/public/data/` (`critic`, `chaos`, `break-board`, `baseline`, `multilingual`, `voice-agent`, `shield-rules`, `shield-auto-rules`). Every fact is one line, `` `key` = value  [stored | derived | policy] `` — `stored` is read from the data, `derived` is computed from it (`fixes.reachedTarget`, `critic.fixes.ship`, …), `policy` is a project-set constant (`fixes.target = 30`). The pack is bound to a sha256 of its facts (sorted `key=value` lines, timestamp excluded).
- **Runner:** [`runner/cowork.ts`](../runner/cowork.ts) — pure functions: `buildEvidencePack`, `parseEvidenceFacts`, `evidenceHash`, `parseCoworkBrief`, `verifyCoworkBrief`, `buildCoworkRun`. No network, no env values.
- **CLI:** [`scripts/cowork.ts`](../scripts/cowork.ts) → `npm run cowork -- bundle` / `npm run cowork` / `npm run cowork -- --run <dir>`.
- **Site:** `npm run export:site` scrubs (`assertPublicSafe`) and copies `out/cowork/latest.json` to `web/public/data/cowork.json`; the **Ecosystem** tab renders it as the *Cowork — Release Readiness* card.

## Latest run

**Saved 27 Dec 2026, 18:20 IST** in `cowork/runs/2026-12-27b/` (title "ChaosVoice Release Readiness", skill `chaosvoice-release-readiness`, evidence pack snapshot `fa64a890c041…`, 112 facts — the pack now includes the 12-case Voice Agents run). The reply is Cowork's own text, saved verbatim as `brief.md` — never written or edited by hand. The earlier 13:42 IST run (`cowork/runs/2026-12-27/`, 100 facts) is kept in git history.

- **Verdict:** `ship-with-caveats` — *"Ship the three fixes that hit the target with the unchanged baseline, but hold the two missed fixes and the failing voice-agent cases as known caveats."*
- **Citation check:** **6 / 6 claims backed · 23 / 23 claim figures backed · 0 mismatches · 0 uncited** (`npm run cowork` → `out/cowork/latest.json` → `web/public/data/cowork.json`, `stale: false`).

| # | Claim | Status |
|---|---|---|
| 1 | Chaos run broke 25 of 54 cases, max score 70, fix target 30 | `backed` |
| 2 | Three of five fixes reach 30; mut-g2-27 and mut-g2-28 still score 62 and 60 | `backed` |
| 3 | Baseline unchanged at 38 pass, 3 warn, 26 fail of 67 on Bulbul v4 Flash | `backed` |
| 4 | Break Board 54 pass, 6 warn, 7 fail of 67 | `backed` |
| 5 | Multilingual 10 / 10, 0 failures | `backed` |
| 6 | Voice agent: 8 / 12 cases, 6 of 21 graded behaviours failed, 5 of 26 not graded | `backed` |

Cowork agreed with the Token Factory critic, listed the two missed fixes and the four failing voice-agent cases under "what does not ship", and put the missing latency measurement and the ungraded behaviours under gaps. Its prose, risks, next actions and gaps are its own judgement and are shown as such, not fact-checked.

**Verifier notes.** Two tokenizer refinements came out of real runs, both without touching the brief:
1. The first run flagged claims 2 and 3 as `mismatch` with unbacked figures `27, 28` — digits inside the case names `mut-g2-27` / `mut-g2-28`. `extractFigures` now strips identifier tokens (case/rule ids, bracketed fact keys, ISO dates) before scanning.
2. The second run flagged claim 3 with unbacked figure `4` — the digit inside the model name `Bulbul v4 Flash`. `extractFigures` now also strips letter-digit names (`v4`, `MP3`, `gpt4o`). Plain numbers, grouped/decimal figures and hyphenated quantities like `10-target` are still scanned; regression tests cover both sides.

## Running it (and re-running)

The latest run above is saved. To repeat it after the data changes (or re-run in a fresh dashboard chat):

1. In Cowork → **Skills**, the skill `chaosvoice-release-readiness` exists (created from [`cowork/skill/SKILL.md`](../cowork/skill/SKILL.md) — name, description and instructions as below). If it is missing, create it:
   - **Name:** `chaosvoice-release-readiness`
   - **Description:** `Review ChaosVoice's release evidence and write a ship / no-ship brief where every claim cites fact keys from the evidence pack.`
   - **Instructions:** everything after the `---` frontmatter, from `# ChaosVoice release-readiness analyst` down.
2. `npm run cowork -- bundle` → writes `out/cowork/evidence.md` and prints its fact count, size and sha256.
3. New Cowork chat → select the skill → attach `out/cowork/evidence.md` (if attaching fails, paste the pack text into the message) → paste the prompt from [`cowork/task.md`](../cowork/task.md).
4. Save the run verbatim under a new `cowork/runs/<YYYY-MM-DD>/` (the latest directory wins, so a re-run on the same day goes in a later date folder or the specific one is picked with `-- --run`):
   - `brief.md` — Cowork's **whole** reply (Markdown brief + fenced JSON block), copied as returned. Never trim or edit it; if it breaks the contract, re-run Cowork.
   - `evidence.md` — a copy of the `out/cowork/evidence.md` that was attached.
   - `meta.json`:

     ```json
     {
       "skill": "chaosvoice-release-readiness",
       "agent": "<label shown in Cowork>",
       "task": "<exact prompt sent>",
       "runAt": "<ISO timestamp with zone, e.g. 2026-12-26T21:40:00+05:30>",
       "evidenceSha256": "<sha256 printed by npm run cowork -- bundle>"
     }
     ```
5. Verify and publish:

   ```bash
   npm run cowork              # verify the latest run → out/cowork/latest.json
   npm run export:site         # scrub + copy to web/public/data/cowork.json (restore unrelated web/public files)
   npm run web:build           # rebuild the site
   ```

`npm run cowork` picks the lexicographically greatest directory under `cowork/runs/` (git does not keep mtimes); `npm run cowork -- --run cowork/runs/<date>` picks a specific run. It refuses a run whose `evidence.md` does not hash to `meta.json.evidenceSha256` and marks the run `stale: true` when the current data's pack hash differs from the run's snapshot.

## The output contract

Cowork is asked for two parts: a short Markdown brief (`## Verdict`, `## What ships`, `## What does not`, `## Open risks`, `## What would change the verdict`, `## Gaps`) and **one fenced `json` block**:

```json
{
  "verdict": "ship | ship-with-caveats | hold",
  "headline": "one sentence",
  "claims": [{ "claim": "one sentence", "facts": ["critic.run.breaks", "chaos.summary.breaks"] }],
  "risks": ["…"],
  "nextActions": ["…"],
  "gaps": ["…"]
}
```

- `parseCoworkBrief` takes the **last** fenced json block that has a string `verdict` and an array `claims` (a reply may quote an example block first), tolerates CRLF / trailing spaces from copy-paste, and throws a readable error when the contract is broken. An empty `facts: []` is allowed so the verifier can mark that claim `uncited`.
- `rawBrief` is the whole reply verbatim; the prose before the JSON block is derived for display only.

## The citation check

`verifyCoworkBrief(parsed, evidenceMarkdown)` checks each claim against the pack it was given:

| Status | Meaning |
|---|---|
| **`backed`** | Every cited key exists in the pack **and** every number token in the claim is backed by a cited numeric fact |
| **`mismatch`** | A cited key is unknown, or a number token in the claim is not in the cited numeric facts (`unknownFacts` / `unbackedFigures`) |
| **`uncited`** | No facts cited (`facts: []`) — never counted as resolved, even when its digits are real |

- Figures are number tokens (`\d[\d,]*(?:\.\d+)?`), canonicalized (`1,50,000` → `150000`, `30.0` → `30`).
- **Identifier names are not figures.** Before scanning, `extractFigures` strips bracketed fact keys (`fixes[mut-g2-27].after`), letter-led identifier tokens containing a separator (`mut-g2-27`, `gpt-4o`, `deepseekv4.1-flash-1214`), letter-digit names (`v4`, `MP3`, `gpt4o`) and ISO dates (`2026-12-27`) — their digits are names, not claimed quantities. Plain numbers, grouped/decimal figures and hyphenated quantities (`10-target`, `10-language`) are still scanned. (Two refinements came from real runs: case ids `mut-g2-27` / `mut-g2-28` were flagged as `27, 28`; `v4` in `Bulbul v4 Flash` was flagged as `4`.)
- Only **numeric** facts back figures — never free text such as `critic.summary`, `critic.model`, run ids or rule lists.
- **Limits:** number words ("three", "five") are not scanned; the headline, risks, next actions, gaps and the Markdown prose are Cowork's judgement and are not fact-checked.
- This is a **citation check, not a judgement check** — `backed` is never called "verified". Mismatches are published as found, never hidden.

## Confidentiality

- The evidence pack is built only from committed public data, so it never contains `TTS_MODEL`, `PREVIEW_HOST` or an API key.
- The skill instructs Cowork to call the early-access model only **"Sarvam's latest TTS model"** and never to guess or invent a model name or ID (Bulbul v4 Flash is the public baseline and may be named).
- `export:site` runs `assertPublicSafe` over the whole exported run, and `npm run check:secrets` scans tracked files and full git history before every push. If a reply ever leaks the model name, re-run Cowork — do not patch `brief.md`.
