# Sarvam Break Lab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a stress-testing lab for Sarvam's early-access TTS model that runs a ~60-case adversarial suite, scores it with automated oracles, publishes a static Break Board, exports a private feedback report, and produces one polished audio drama in Showcase Studio.

**Architecture:** A local Node/Express runner wraps the Sarvam APIs (TTS, Saaras STT, 105B chat, Prism decisions), runs the suite with caching and retries, and writes a run JSON plus audio clips to `out/`. A Vite + React frontend reads a scrubbed public export (`web/public/data/`) for the static GitHub Pages build and talks to the local API for live runs and human review. Scripts handle CLI runs, report generation, static export and secret scanning.

**Tech Stack:** Node 24, TypeScript strict (ESM), Express 4, `sarvamai@1.1.27-alpha.1`, Vitest, Supertest, Vite + React 18, ffmpeg 8.1, GitHub Pages via Actions.

**Spec:** `docs/superpowers/specs/2026-12-25-sarvam-break-lab-design.md`

## Global Constraints

- Public name for the model is **"Sarvam's latest TTS model"**. The model ID lives only in untracked `.env` (`TTS_MODEL`); no tracked file, UI copy, caption, log or export may contain the model ID, the preview docs URL, or the API key.
- TTS: REST `POST /text-to-speech` only; 500 chars/request including tags; 12 tags only (`<happy> <sad> <angry> <fear> <confused> <lust> <whisper> <shout>`, `[LAUGH] [CRY] [SIGH] [COUGH]`); `speaker` required; 90s client timeout; 150 req/min.
- Saaras STT: `POST /speech-to-text`, `model="saaras:v4"`, `mode="transcribe"`, max 30s per request.
- 105B chat: `POST /v2/chat/completions`, `model="sarvam-105b"`. Prism: `POST /v2/systemone`, `model="sarvam-prism"`.
- Headline pass rate = PASS / total; WARN reported separately; worst offenders = FAILs first, WARNs in their own section.
- Public exports are scrubbed of `requestId`s; the private report keeps them.
- Commit every day Dec 25–29; deadline 12 AM IST Dec 30.
- Windows + PowerShell shell; use `npm` scripts, not bash-only syntax.

## Review Focus

- TTS returns 200 with empty `audios` or invalid base64 → case must be FAIL, never crash the run.
- STT fails or times out → oracle degrades gracefully (skips tag-leak/WER, adds a WARN "stt unavailable"), run continues.
- Expected-400 cases (tags-only, 501 chars) return no audio → runner must skip metrics/STT and evaluate transport only.
- Non-WAV codec outputs (mp3, opus) → metrics decode via ffmpeg; if ffmpeg fails, record WARN, not a crash.
- Public export containing a model ID, preview URL or `requestId` → `assertPublicSafe` throws and the export fails.

---

### Task 1: Test harness, shared types, text utilities

**Files:**
- Modify: `package.json` (add `test` script; devDeps `vitest`, `supertest`, `@types/supertest`)
- Create: `vitest.config.ts`
- Create: `runner/types.ts`
- Create: `runner/text.ts`
- Test: `tests/text.test.ts`

**Interfaces:**
- Produces: `TAGS: readonly string[]`; `stripTags(text: string): string`; `normalizeWords(text: string): string[]`; `wordErrorRate(ref: string, hyp: string): number`; `detectTagLeak(transcript: string, tags: string[]): string[]`; all types in `runner/types.ts` (`Dimension`, `Verdict`, `HumanVerdict`, `TtsSettings`, `Case`, `TtsOutcome`, `SttOutcome`, `AudioMetrics`, `Finding`, `CaseResult`, `RunSummary`, `RunResult`, and `TtsRequest = Parameters<SarvamAIClient["textToSpeech"]["convert"]>[0]`).

- [ ] **Step 1: Add test tooling**

```bash
npm install -D vitest supertest @types/supertest
```
Add `"test": "vitest run"` to `package.json` scripts. `vitest.config.ts`: `test: { include: ["tests/**/*.test.ts", "web/src/**/*.test.ts"], environment: "node" }`.

- [ ] **Step 2: Write failing tests in `tests/text.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { stripTags, normalizeWords, wordErrorRate, detectTagLeak } from "../runner/text";

describe("stripTags", () => {
  it("removes all 12 tags and keeps words", () => {
    expect(stripTags("<fear>Who's there? <happy>Oh, it's you! [LAUGH]</happy> Come in.")).toBe("Who's there? Oh, it's you! Come in.");
  });
  it("removes closing tags and unknown bracket tags", () => {
    expect(stripTags("<sad>Bye</sad> [YAWN] now")).toBe("Bye now");
  });
});
describe("wordErrorRate", () => {
  it("is 0 for identical text", () => expect(wordErrorRate("the last train home", "the last train home")).toBe(0));
  it("is 0.25 for one substitution in four words", () => expect(wordErrorRate("the last train home", "the last train house")).toBeCloseTo(0.25));
  it("handles Devanagari words", () => expect(wordErrorRate("आखिरी ट्रेन", "आखिरी ट्रेन")).toBe(0));
});
describe("detectTagLeak", () => {
  it("flags a spoken tag word", () => expect(detectTagLeak("happy you came back", ["<happy>"])).toEqual(["happy"]));
  it("flags a spoken sound tag", () => expect(detectTagLeak("I knew you would laugh", ["[LAUGH]"])).toEqual(["laugh"]));
  it("returns empty when no tag word is spoken", () => expect(detectTagLeak("you came back", ["<happy>", "[LAUGH]"])).toEqual([]));
});
```

- [ ] **Step 3: Run `npm test` — expect failure (module not found).**

- [ ] **Step 4: Implement `runner/types.ts` and `runner/text.ts`**

`runner/text.ts`: `TAGS` = the 12 tags; `stripTags` removes any `<...>` or `[...]` token; `normalizeWords` lowercases, strips punctuation, splits on whitespace; `wordErrorRate` = Levenshtein over word arrays / max(ref.length, 1); `detectTagLeak` maps each tag to its spoken word (`<happy>`→`happy`, `[LAUGH]`→`laugh`, etc.) plus a small Devanagari transliteration list (`हैप्पी`, `लाफ`, `कफ`, `सैड`, `गुस्सा`→skip, keep only unambiguous ones), checks normalized transcript tokens.

- [ ] **Step 5: Run `npm test` — expect PASS. Commit.**

```bash
git add package.json package-lock.json vitest.config.ts runner/types.ts runner/text.ts tests/text.test.ts
git commit -m "feat: add shared types and text utilities with tests"
```

---

### Task 2: Audio parsing and metrics

**Files:**
- Create: `runner/audio.ts`
- Test: `tests/audio.test.ts`

**Interfaces:**
- Produces: `parseWav(buf: Buffer): WavInfo` (`{sampleRate, channels, bitsPerSample, samples: Int16Array}`); `computeMetrics(wav: WavInfo): AudioMetrics`; `toWav(buf: Buffer, ext: string): Promise<Buffer>` (ffmpeg decode for non-WAV; throws on failure).

- [ ] **Step 1: Write failing tests in `tests/audio.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { parseWav, computeMetrics } from "../runner/audio";

function makeWav(samples: Int16Array, sampleRate = 22050): Buffer { /* 44-byte RIFF header + PCM16 mono data */ }

describe("audio", () => {
  it("parses a 1s 440Hz sine: duration ~1s, rms ~0.7, no clipping", () => {
    const wav = parseWav(makeWav(sine(22050, 440, 0.9)));
    const m = computeMetrics(wav);
    expect(m.durationSec).toBeCloseTo(1, 1);
    expect(m.rms).toBeGreaterThan(0.5);
    expect(m.clippingRatio).toBe(0);
  });
  it("detects clipping on a full-scale square wave", () => {
    const m = computeMetrics(parseWav(makeWav(square(22050, 32767))));
    expect(m.clippingRatio).toBeGreaterThan(0.5);
  });
  it("reports silence ratio ~1 for silence", () => {
    const m = computeMetrics(parseWav(makeWav(new Int16Array(22050))));
    expect(m.silenceRatio).toBeGreaterThan(0.95);
    expect(m.rms).toBe(0);
  });
  it("throws on non-WAV bytes", () => expect(() => parseWav(Buffer.from("not a wav"))).toThrow());
});
```

- [ ] **Step 2: Run `npm test` — expect failure.**

- [ ] **Step 3: Implement `runner/audio.ts`**

`parseWav`: verify `RIFF`/`WAVE`, find `fmt ` and `data` chunks, require PCM16 (`bitsPerSample === 16`), return samples. `computeMetrics`: duration = samples.length / channels / sampleRate; rms = sqrt(mean((s/32768)^2)); peak = max |s|/32768; clippingRatio = fraction of samples with |s| ≥ 32760; silenceRatio = fraction of 20ms windows whose RMS < 0.01. `toWav`: `execFile("ffmpeg", ["-y","-i","pipe:0","-ac","1","-ar","16000","-f","wav","pipe:1"])` with input buffer, promisified.

- [ ] **Step 4: Run `npm test` — expect PASS. Commit.**

```bash
git add runner/audio.ts tests/audio.test.ts
git commit -m "feat: add WAV parsing and audio metrics"
```

---

### Task 3: The ~60-case test suite

**Files:**
- Create: `runner/suite.ts`
- Test: `tests/suite.test.ts`

**Interfaces:**
- Produces: `SUITE: Case[]`; `SUITE_VERSION = "1.0.0"`; `validateSuite(suite: Case[]): string[]` (returns problems, empty = valid).

- [ ] **Step 1: Write failing tests in `tests/suite.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { SUITE, SUITE_VERSION, validateSuite } from "../runner/suite";
import { TAGS } from "../runner/text";

describe("suite", () => {
  it("has 55-70 cases with unique ids", () => {
    expect(SUITE.length).toBeGreaterThanOrEqual(55);
    expect(SUITE.length).toBeLessThanOrEqual(70);
    expect(new Set(SUITE.map(c => c.id)).size).toBe(SUITE.length);
  });
  it("covers all six dimensions and all 12 tags", () => {
    expect(new Set(SUITE.map(c => c.dimension))).toEqual(new Set(["tag-adherence","tag-mechanics","languages","limits","voices","settings"]));
    const tagCases = SUITE.filter(c => c.dimension === "tag-adherence");
    expect(tagCases.map(c => c.tags?.[0]).sort()).toEqual([...TAGS].sort());
  });
  it("tag-adherence prompts never contain the tag word", () => {
    for (const c of SUITE.filter(c => c.dimension === "tag-adherence")) {
      const word = c.tags![0].replace(/[<>\[\]]/g, "").toLowerCase();
      expect(c.text.toLowerCase()).not.toContain(word);
    }
  });
  it("has exact boundary cases 499/500/501 and expected 400s", () => {
    const byId = Object.fromEntries(SUITE.map(c => [c.id, c]));
    expect(byId["limits-499"].text.length).toBe(499);
    expect(byId["limits-500"].text.length).toBe(500);
    expect(byId["limits-501"].text.length).toBe(501);
    expect(byId["limits-501"].expect?.status).toBe(400);
    expect(byId["tag-tags-only"].expect?.status).toBe(400);
  });
  it("passes validateSuite", () => expect(validateSuite(SUITE)).toEqual([]));
});
```

- [ ] **Step 2: Run `npm test` — expect failure.**

- [ ] **Step 3: Implement `runner/suite.ts`**

Write the cases from spec §8.2: 12 tag-adherence (one per tag, prompts fit the emotion, never contain the tag word, suitable voices e.g. `aparna_en_companion`, `mukul_hi_suspense`, `chhavi_hi_kids`); ~10 tag-mechanics (fade, `</sad>`, two emotions, `[YAWN]`, `[/LAUGH]`, SSML, Markdown, tags-only expect 400, Devanagari tag, `<HAPPY>`); ~10 languages (Hindi native vs romanised, Hinglish, Bengali, Tamil, Telugu, Gujarati, Kannada, Marathi, Punjabi, Odia `od-IN`, English with `वाराणसी`); ~10 limits (499/500/501, empty expect 400, whitespace, single word, punctuation, `3/11`, currency, URL, emoji, ALL CAPS, repeated chars, newlines); ~8 voices (whisper voice vs news voice, omitted speaker, Flash-only voice expect 400 e.g. a Dec-2026 voice, mismatch, kids+angry, suspense+laugh, uppercase speaker expect 400); ~8 settings (pace 0.5/2.0, pitch ±0.5, loudness 0.1/2.5, sample rate 8000/48000, codec mp3, opus at 22050 expect 400, opus at 24000 ok). `validateSuite` checks unique ids, known dimensions, text ≤ 500 unless `expect.status === 400`, tags from `TAGS`.

- [ ] **Step 4: Run `npm test` — expect PASS. Commit.**

```bash
git add runner/suite.ts tests/suite.test.ts
git commit -m "feat: add 60-case adversarial suite"
```

---

### Task 4: Sarvam client wrapper (TTS, STT, chat, Prism) with cache, retries, call log

**Files:**
- Create: `runner/sarvam.ts`
- Test: `tests/sarvam.test.ts`

**Interfaces:**
- Produces: `class SarvamClient` with constructor `{apiKey, ttsModel, outDir?, fetchImpl?, ttsImpl?, sleep?}` and methods `tts(req: TtsRequest): Promise<TtsOutcome>`, `stt(audio: Buffer, filename?: string): Promise<SttOutcome>`, `chat(messages: {role: "system"|"user"|"assistant"; content: string}[]): Promise<string>`, `prism(state: string, questions: Record<string, unknown>): Promise<Record<string, {type: string; [k: string]: unknown}>>`.

- [ ] **Step 1: Write failing tests in `tests/sarvam.test.ts`**

```ts
import { describe, it, expect, vi } from "vitest";
import { SarvamClient } from "../runner/sarvam";

const okTts = async () => ({ audios: [Buffer.from("RIFF....").toString("base64")], request_id: "req_1", warnings: [] });

describe("SarvamClient", () => {
  it("caches identical TTS requests (second call does not hit the API)", async () => {
    const ttsImpl = vi.fn(okTts);
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), ttsImpl });
    await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    expect(ttsImpl).toHaveBeenCalledTimes(1);
  });
  it("retries 503 then succeeds", async () => {
    const ttsImpl = vi.fn().mockResolvedValueOnce({ status: 503, error: "busy" }).mockResolvedValueOnce(okTts());
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), ttsImpl, sleep: async () => {} });
    const out = await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    expect(out.ok).toBe(true);
    expect(ttsImpl).toHaveBeenCalledTimes(2);
  });
  it("never writes the model id or api key to the call log", async () => {
    const c = new SarvamClient({ apiKey: "secret-key", ttsModel: "secret-model", outDir: tmp(), ttsImpl: okTts });
    await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    const log = readFileSync(join(tmp(), "calls.jsonl"), "utf8");
    expect(log).not.toContain("secret-model");
    expect(log).not.toContain("secret-key");
  });
});
```

- [ ] **Step 2: Run `npm test` — expect failure.**

- [ ] **Step 3: Implement `runner/sarvam.ts`**

`tts`: cache key `sha256(ttsModel|text|language_code|speaker|JSON.stringify(settings))`; cache file `out/cache/<key>.json`; on miss call `ttsImpl` (default: SDK `SarvamAIClient` with `timeoutInSeconds: 90`, `textToSpeech.convert`), retry 429/503/504 up to 3 with `Retry-After` or 500ms·2^n, map to `TtsOutcome` (`ok`, `status`, `requestId`, `warnings`, `audio`, `latencyMs`, `error`), append to `out/calls.jsonl` without model ID/key. `stt`: raw `fetch` multipart to `https://api.sarvam.ai/speech-to-text` with `model=saaras:v4`, `mode=transcribe`, header `api-subscription-key`; returns `{ok, transcript, languageCode, error}`. `chat`: `POST /v2/chat/completions` `{model:"sarvam-105b", messages}` → `choices[0].message.content`. `prism`: `POST /v2/systemone` `{model:"sarvam-prism", state, questions}` → `answers`.

- [ ] **Step 4: Run `npm test` — expect PASS. Commit.**

```bash
git add runner/sarvam.ts tests/sarvam.test.ts
git commit -m "feat: add Sarvam client wrapper with cache, retries and call log"
```

---

### Task 5: Oracles, run orchestration, aggregation

**Files:**
- Create: `runner/oracles.ts`
- Create: `runner/run.ts`
- Test: `tests/oracles.test.ts`, `tests/run.test.ts`

**Interfaces:**
- Produces: `evaluateCase(c: Case, tts: TtsOutcome, stt: SttOutcome | null, metrics: AudioMetrics | null): { verdict: Verdict; findings: Finding[]; wer?: number; tagLeak?: boolean }`; `runSuite(client: SarvamClient, opts?: {concurrency?: number; outDir?: string; suite?: Case[]; onProgress?: (done: number, total: number, r: CaseResult) => void}): Promise<RunResult>`; `summarize(cases: CaseResult[]): RunSummary`; `applyHumanVerdict(run: RunResult, caseId: string, verdict: HumanVerdict): RunResult`.

- [ ] **Step 1: Write failing tests in `tests/oracles.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { evaluateCase } from "../runner/oracles";
import type { Case, TtsOutcome, SttOutcome, AudioMetrics } from "../runner/types";

const base: Case = { id: "t1", dimension: "tag-adherence", title: "happy", text: "<happy>You came back!", language_code: "en-IN", speaker: "aparna_en_companion", tags: ["<happy>"] };
const okTts: TtsOutcome = { ok: true, status: 200, warnings: [], latencyMs: 1200, audio: Buffer.from("x") };
const goodMetrics: AudioMetrics = { durationSec: 2, rms: 0.2, peak: 0.8, clippingRatio: 0, silenceRatio: 0.1 };
const goodStt: SttOutcome = { ok: true, transcript: "You came back", languageCode: "en-IN" };

describe("evaluateCase", () => {
  it("PASS when everything is clean", () => expect(evaluateCase(base, okTts, goodStt, goodMetrics).verdict).toBe("PASS"));
  it("FAIL on tag leak", () => expect(evaluateCase(base, okTts, { ...goodStt, transcript: "happy you came back" }, goodMetrics).verdict).toBe("FAIL"));
  it("FAIL on word drop (WER > 0.25)", () => expect(evaluateCase(base, okTts, { ...goodStt, transcript: "came" }, goodMetrics).verdict).toBe("FAIL"));
  it("WARN when STT is unavailable but audio is fine", () => {
    const r = evaluateCase(base, okTts, { ok: false, error: "timeout" }, goodMetrics);
    expect(r.verdict).toBe("WARN");
  });
  it("FAIL when 200 has no audio", () => expect(evaluateCase(base, { ...okTts, audio: undefined }, null, null).verdict).toBe("FAIL"));
  it("PASS on expected 400 with no audio (transport only)", () => {
    const c: Case = { ...base, id: "e400", expect: { status: 400 } };
    expect(evaluateCase(c, { ok: false, status: 400, warnings: [], latencyMs: 300 }, null, null).verdict).toBe("PASS");
  });
  it("FAIL when expected 400 returns 200", () => {
    const c: Case = { ...base, id: "e400", expect: { status: 400 } };
    expect(evaluateCase(c, okTts, goodStt, goodMetrics).verdict).toBe("FAIL");
  });
  it("WARN on non-empty warnings", () => expect(evaluateCase(base, { ...okTts, warnings: ["tag changed"] }, goodStt, goodMetrics).verdict).toBe("WARN"));
  it("FAIL on clipped audio", () => expect(evaluateCase(base, okTts, goodStt, { ...goodMetrics, clippingRatio: 0.2 }).verdict).toBe("FAIL"));
  it("FAIL on latency > 30s", () => expect(evaluateCase(base, { ...okTts, latencyMs: 31000 }, goodStt, goodMetrics).verdict).toBe("FAIL"));
});
```

- [ ] **Step 2: Run `npm test` — expect failure.**

- [ ] **Step 3: Implement `runner/oracles.ts`** with the rules table from spec §8.3 (transport, warnings, tag leak, WER, language mismatch on pure-language cases, duration < 0.3s, clipping > 0.1%, silence > 60%, latency, tag-effect proxy using RMS/pace when both cases exist — proxy evaluated in `summarize` or as a post-pass; keep `evaluateCase` per-case and add `tagEffectWarnings(cases: CaseResult[]): Finding[]` applied in `runSuite`).

- [ ] **Step 4: Write failing tests in `tests/run.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { runSuite, summarize, applyHumanVerdict } from "../runner/run";

const fakeClient = (failIds: string[] = []) => ({
  tts: async (req: any) => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(), requestId: "r_" + req.text.slice(0, 4) }),
  stt: async () => ({ ok: true, transcript: "hello world", languageCode: "en-IN" }),
} as any);

describe("runSuite", () => {
  it("runs every case, writes run JSON, and summarizes", async () => {
    const run = await runSuite(fakeClient(), { suite: [c1, c2], outDir: tmp(), concurrency: 1 });
    expect(run.cases).toHaveLength(2);
    expect(run.summary.total).toBe(2);
    expect(existsSync(join(tmp(), "runs", run.runId + ".json"))).toBe(true);
  });
  it("applyHumanVerdict stores the verdict and timestamp", () => {
    const run = sampleRun();
    const next = applyHumanVerdict(run, run.cases[0].caseId, "confirmed");
    expect(next.cases[0].humanVerdict).toBe("confirmed");
    expect(next.cases[0].reviewedAt).toBeTruthy();
  });
  it("records a WARN instead of crashing when a non-WAV clip cannot be decoded", async () => {
    const client = { tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: Buffer.from("garbage"), codec: "mp3" }), stt: async () => ({ ok: true, transcript: "x", languageCode: "en-IN" }) } as any;
    const run = await runSuite(client, { suite: [{ ...c1, settings: { output_audio_codec: "mp3" } }], outDir: tmp(), concurrency: 1 });
    expect(run.cases[0].findings.some(f => f.rule === "audio-decode")).toBe(true);
    expect(run.cases[0].verdict).not.toBe("PASS");
  });
});
```

- [ ] **Step 5: Implement `runner/run.ts`** — worker pool (concurrency default 2), per case: `tts` → if audio, save `out/audio/<runId>/<caseId>.<ext>`, compute metrics (convert via `toWav` when codec ≠ wav; on ffmpeg failure add WARN finding), call `stt` on WAV (skip when no audio or expected error), `evaluateCase`, collect; write `out/runs/<runId>.json` at end and after each case (incremental); `summarize` computes pass/warn/fail, byDimension, latency p50/p95/max, worstOffenders (FAILs sorted by number of findings, then WARNs); `applyHumanVerdict` returns a new run and persists via caller.

- [ ] **Step 6: Run `npm test` — expect PASS. Commit.**

```bash
git add runner/oracles.ts runner/run.ts tests/oracles.test.ts tests/run.test.ts
git commit -m "feat: add oracles, run orchestration and aggregation"
```

---

### Task 6: CLI runner + first real run

**Files:**
- Create: `scripts/run-suite.ts`
- Modify: `package.json` (`"run:suite": "tsx scripts/run-suite.ts"`)

**Interfaces:**
- Consumes: `SarvamClient`, `runSuite`, `SUITE`.
- Produces: `out/runs/<runId>.json`, `out/audio/<runId>/*`, console summary.

- [ ] **Step 1: Implement `scripts/run-suite.ts`** — load `dotenv/config`, validate `SARVAM_API_KEY`/`TTS_MODEL`, create client, run suite with `onProgress` printing `[done/total] id verdict`, print summary table (pass/warn/fail, by dimension, latency), print run path.
- [ ] **Step 2: Run `npm run run:suite`** — expect a completed run with ~60 cases; inspect `out/runs/*.json` for failures and warnings. Do not commit `out/`.
- [ ] **Step 3: Commit.**

```bash
git add scripts/run-suite.ts package.json
git commit -m "feat: add CLI suite runner"
```

---

### Task 7: Scrub, feedback report, secret check

**Files:**
- Create: `runner/scrub.ts`
- Create: `runner/report.ts`
- Create: `scripts/check-secrets.ts`
- Create: `scripts/build-report.ts`
- Test: `tests/scrub.test.ts`, `tests/report.test.ts`

**Interfaces:**
- Produces: `assertPublicSafe(value: unknown, secrets: {modelId: string; previewHost: string; apiKey?: string}): void`; `scrubRun(run: RunResult): RunResult` (drops `requestId` fields); `buildFeedbackReport(run: RunResult, meta?: ReportMeta): {markdown: string; json: object}`; `scanSecrets(text: string, secrets: {modelId: string; previewHost: string; apiKey?: string}): string[]`.

- [ ] **Step 1: Write failing tests**

```ts
// tests/scrub.test.ts
import { describe, it, expect } from "vitest";
import { assertPublicSafe, scrubRun } from "../runner/scrub";

const secrets = { modelId: "secret-model-id", previewHost: "preview.example.test", apiKey: "sk-123" };

describe("scrub", () => {
  it("throws when the model id appears", () => expect(() => assertPublicSafe({ note: "uses secret-model-id" }, secrets)).toThrow());
  it("throws when the preview host appears", () => expect(() => assertPublicSafe({ url: "https://preview.example.test/x" }, secrets)).toThrow());
  it("throws when a requestId key is present", () => expect(() => assertPublicSafe({ requestId: "r1" }, secrets)).toThrow());
  it("passes clean data", () => expect(() => assertPublicSafe({ title: "Break Board", cases: [] }, secrets)).not.toThrow());
  it("scrubRun removes requestId but keeps humanVerdict", () => {
    const out = scrubRun(sampleRunWithRequestIds());
    expect(JSON.stringify(out)).not.toContain("requestId");
    expect(out.cases[0].humanVerdict).toBe("confirmed");
  });
});
```

```ts
// tests/report.test.ts
import { describe, it, expect } from "vitest";
import { buildFeedbackReport } from "../runner/report";

describe("buildFeedbackReport", () => {
  it("includes the paste-ready block, per-dimension findings and top failures with request ids", () => {
    const { markdown, json } = buildFeedbackReport(sampleRun(), { name: "Gourav", project: "Sarvam Break Lab" });
    expect(markdown).toContain("Full Name");
    expect(markdown).toContain("What we tested");
    expect(markdown).toContain("What broke");
    expect(markdown).toContain("What we'd fix first");
    expect(JSON.stringify(json)).toContain("requestId");
  });
});
```

- [ ] **Step 2: Run `npm test` — expect failure.**

- [ ] **Step 3: Implement `runner/scrub.ts` and `runner/report.ts`** per spec §8.6 and §9. `scanSecrets` returns matched secret labels; `assertPublicSafe` throws if any match or if any object key is `requestId`. `scripts/check-secrets.ts` runs `git ls-files -z` file contents + `git log -p --all` through `scanSecrets`, exits 1 on hits, prints "clean" otherwise. `scripts/build-report.ts` loads latest run, writes `out/feedback-report.md` + `.json`.

- [ ] **Step 4: Run `npm test` — expect PASS; run `npm run check:secrets` — expect clean. Commit.**

```bash
git add runner/scrub.ts runner/report.ts scripts/check-secrets.ts scripts/build-report.ts tests/scrub.test.ts tests/report.test.ts package.json
git commit -m "feat: add scrub, feedback report and secret check"
```

---

### Task 8: Express API

**Files:**
- Create: `server/app.ts`, `server/index.ts`
- Test: `tests/app.test.ts`

**Interfaces:**
- Produces: `createApp(deps: {client: SarvamClient; outDir: string; runSuiteImpl?: typeof runSuite}): express.Express`; routes `GET /api/health`, `POST /api/runs`, `GET /api/runs/:id`, `GET /api/audio/:runId/:file`, `POST /api/runs/:id/review`, `POST /api/showcase`, `POST /api/export/report`.

- [ ] **Step 1: Write failing tests in `tests/app.test.ts`** (supertest): health returns `{ok:true, keyConfigured:true, modelConfigured:true}` and never leaks the key/model; `POST /api/runs` returns `{runId}` and `GET /api/runs/:id` transitions to done with fake `runSuiteImpl`; unknown run → 404; review updates `humanVerdict`; path traversal in `/api/audio/../../.env` → 400/404.

- [ ] **Step 2: Run `npm test` — expect failure.**

- [ ] **Step 3: Implement `server/app.ts`** with an in-memory run store `Map<string, {status, done, total, run?}>`, async run start, JSON body parsing, static serving of `web/dist` when present, and `server/index.ts` listening on `PORT` (default 8787).

- [ ] **Step 4: Run `npm test` — expect PASS. Commit.**

```bash
git add server/app.ts server/index.ts tests/app.test.ts
git commit -m "feat: add local API server"
```

---

### Task 9: Frontend shell + Break Board

**Files:**
- Create: `web/index.html`, `web/vite.config.ts`, `web/src/main.tsx`, `web/src/App.tsx`, `web/src/styles.css`, `web/src/lib/data.ts`, `web/src/lib/format.ts`, `web/src/pages/Board.tsx`, `web/src/pages/Method.tsx`
- Test: `web/src/lib/format.test.ts`
- Modify: `package.json` (deps `react`, `react-dom`; devDeps `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`; scripts `web:dev`, `web:build`)

**Interfaces:**
- Produces: `formatPct(n: number): string`, `verdictClass(v: Verdict): string`, `loadBoard(): Promise<BoardData>`; `BoardData = {runId, startedAt, summary, cases}` (scrubbed).

- [ ] **Step 1: Install deps and write failing test for `format.ts`** (`formatPct(0.823)` → `"82%"`, `verdictClass("FAIL")` → `"fail"`).
- [ ] **Step 2: Implement `format.ts`, `data.ts`, Vite config** (`root: "web"`, `base: "/sarvam-break-lab/"`, `build.outDir: "dist"`, proxy `/api` → `http://localhost:8787`).
- [ ] **Step 3: Build `Board.tsx`** per spec §8.4: header ("Sarvam's latest TTS model — Break Board", run date, pass/warn/fail), dimension cards, latency strip, worst offenders (FAILs) with `<audio controls src={clip}>`, transcript, rule fired, human badge; separate Warnings section; filters by dimension and verdict. `Method.tsx`: oracle rules table, thresholds, limitations. Visual direction: dark ink lab-notebook, monospace data, amber/red/green verdict accents, generous spacing.
- [ ] **Step 4: Run `npm test` and `npm run web:build` — expect PASS and a built `web/dist`. Commit.**

```bash
git add web package.json package-lock.json
git commit -m "feat: add Break Board frontend"
```

---

### Task 10: Lab page — live run + human review

**Files:**
- Create: `web/src/pages/Lab.tsx`
- Modify: `web/src/App.tsx` (routes `/`, `/lab`, `/showcase`, `/method` — simple hash or state router, no react-router dependency)

**Interfaces:**
- Consumes: `POST /api/runs`, `GET /api/runs/:id`, `POST /api/runs/:id/review`, `GET /api/audio/:runId/:file`.

- [ ] **Step 1: Implement `Lab.tsx`** — "Run suite" button, progress bar polling every 800ms, case table with verdict chips; Review mode listing shortlist (all tag-adherence + WARN/FAIL, cap 24) with `<audio>` player, intended tag, transcript, auto verdict, and Confirmed / Not confirmed / Skip buttons posting to the review endpoint.
- [ ] **Step 2: Run `npm run web:build` — expect success. Commit.**

```bash
git add web/src/pages/Lab.tsx web/src/App.tsx
git commit -m "feat: add local Lab page with live run and review mode"
```

---

### Task 11: Showcase Studio

**Files:**
- Create: `data/showcase-script.json`
- Create: `runner/showcase.ts`, `scripts/build-showcase.ts`
- Create: `web/src/pages/Showcase.tsx`
- Test: `tests/showcase.test.ts`

**Interfaces:**
- Produces: `validateScript(script: ShowcaseScript): string[]`; `buildShowcase(client: SarvamClient, script: ShowcaseScript, opts?: {takes?: number; outDir?: string}): Promise<ShowcaseResult>`; `ShowcaseResult = {title, audioFile, durationSec, captions: {index, start, end, text, speaker, tags}[], lines: {line, takes, chosenTake, reason}[]}`.

- [ ] **Step 1: Write failing tests in `tests/showcase.test.ts`** — script "The Last Train Home" validates (2 voices, 6 tags, every line ≤ 500 chars, valid tags); `buildShowcase` with fake client generates `takes` per line, rejects a take with warnings, picks the clean take, returns captions with monotonic start/end and total duration equal to sum of chosen clips.
- [ ] **Step 2: Implement `data/showcase-script.json`** — Hinglish suspense-comedy, 2 voices, tags `<fear> <whisper> <happy> [LAUGH] [SIGH] <shout>`, ~8–12 lines, each ≤ 500 chars.
- [ ] **Step 3: Implement `runner/showcase.ts`** — per line: `takes` (default 2) TTS calls; auto-reject takes with warnings or tag leak (STT); choose first clean, else take 1 with reason "no clean take"; ffmpeg concat with 250ms silence between clips → `out/showcase/last-train-home.mp3`; captions from clip durations; Director's Log with request_ids (private) and a redacted public copy.
- [ ] **Step 4: Implement `Showcase.tsx`** — audio player, captions list, cast/tags, redacted Director's Log. `scripts/build-showcase.ts` CLI writes `out/showcase/showcase.json`.
- [ ] **Step 5: Run `npm test`, `npm run showcase`, `npm run web:build` — expect PASS. Commit.**

```bash
git add data/showcase-script.json runner/showcase.ts scripts/build-showcase.ts web/src/pages/Showcase.tsx tests/showcase.test.ts package.json
git commit -m "feat: add Showcase Studio audio drama pipeline and page"
```

---

### Task 12: Static export, GitHub Pages, public repo

**Files:**
- Create: `scripts/export-site.ts`
- Create: `.github/workflows/deploy.yml`
- Modify: `README.md` (final: what it is, live link, setup, method, confidentiality note)
- Modify: `package.json` (`"export:site": "tsx scripts/export-site.ts"`)

**Interfaces:**
- Consumes: latest `out/runs/*.json`, `out/showcase/showcase.json`, `out/audio/`.
- Produces: `web/public/data/break-board.json`, `web/public/data/showcase.json`, `web/public/audio/*.mp3`.

- [ ] **Step 1: Implement `scripts/export-site.ts`** — pick latest run, `scrubRun`, convert clips to 64kbps mono mp3 via ffmpeg into `web/public/audio/`, rewrite `audioFile` paths, copy showcase (redacted), run `assertPublicSafe` on the final JSON, write files.
- [ ] **Step 2: Add `.github/workflows/deploy.yml`** — on push to `main`: setup-node 24, `npm ci`, `npm run web:build`, upload `web/dist` as Pages artifact, deploy with `actions/deploy-pages`.
- [ ] **Step 3: Run `npm run export:site`, `npm run check:secrets`, `npm run web:build` — expect clean and built. Commit.**
- [ ] **Step 4: Create the public repo and push:** `gh repo create Gourav-Shetty/sarvam-break-lab --public --source . --remote origin --push`; enable Pages via Actions (`gh api -X POST repos/Gourav-Shetty/sarvam-break-lab/pages -f build_type=workflow` or repo settings). Verify the live URL loads.

```bash
git add scripts/export-site.ts .github/workflows/deploy.yml README.md package.json
git commit -m "feat: add static export, Pages deploy and final README"
```

---

### Task 13: Launch checklist, demo script, social posts

**Files:**
- Create: `docs/demo-script.md` (60–90s video script: hook → Break Board → worst offenders clip → Showcase scene → feedback report)
- Create: `docs/social-posts.md` (two posts, tagging @SarvamAI and @SarvamForDevs, saying "Sarvam's latest TTS model", no model ID/link)
- Create: `docs/submission-checklist.md` (final submission form fields, Tally feedback form, leaderboard update form, deadline 12 AM IST Dec 30)

- [ ] **Step 1: Write the three docs; run `npm run check:secrets` on them.**
- [ ] **Step 2: Commit.**

```bash
git add docs/demo-script.md docs/social-posts.md docs/submission-checklist.md
git commit -m "docs: add demo script, social posts and submission checklist"
```

---

## Self-review notes

- Spec coverage: §8.1 runner (Tasks 4–5), §8.2 suite (Task 3), §8.3 oracles (Task 5), §8.4 board (Task 9), §8.5 showcase (Task 11), §8.6 report (Task 7), §8.7 API (Task 8), §9 confidentiality (Tasks 7, 12), §10 leaderboard (Tasks 12–13), §11 timeline (task order).
- Review Focus tests are placed in Task 5 (empty audio, STT failure, expected-400 no audio), Task 2/5 (ffmpeg failure WARN), Task 7 (scrub throws).
- Type names are consistent across tasks (`CaseResult`, `RunResult`, `TtsOutcome`, `SttOutcome`, `AudioMetrics`, `ShowcaseResult`).
