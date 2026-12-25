import { describe, it, expect } from "vitest";
import { evaluateCase } from "../runner/oracles";
import type { Case, TtsOutcome, SttOutcome, AudioMetrics } from "../runner/types";

const base: Case = { id: "t1", dimension: "tag-adherence", title: "happy", text: "<happy>You came back!", language_code: "en-IN", speaker: "aparna_en_companion", tags: ["<happy>"] };
const okTts: TtsOutcome = { ok: true, status: 200, warnings: [], latencyMs: 1200, audio: Buffer.from("x") };
const goodMetrics: AudioMetrics = { durationSec: 2, rms: 0.2, peak: 0.8, clippingRatio: 0, silenceRatio: 0.1, leadingSilenceSec: 0, maxStallSec: 0, stallCount: 0 };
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
  it("FAIL on language mismatch for a pure-language case", () => {
    const c: Case = { id: "lang-ta", dimension: "languages", title: "Tamil", text: "வணக்கம்", language_code: "ta-IN", speaker: "gokul_ta_narration" };
    expect(evaluateCase(c, okTts, { ok: true, transcript: "வணக்கம்", languageCode: "hi-IN" }, goodMetrics).verdict).toBe("FAIL");
  });
  it("skips WER when skipWer is set (normalisation cases)", () => {
    const c: Case = { ...base, id: "limits-currency", dimension: "limits", text: "The total is ₹1,00,000.", tags: undefined, skipWer: true };
    expect(evaluateCase(c, okTts, { ok: true, transcript: "the total is one lakh rupees", languageCode: "en-IN" }, goodMetrics).verdict).toBe("PASS");
  });
});
