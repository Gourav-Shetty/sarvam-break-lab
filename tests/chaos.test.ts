import { describe, it, expect, vi } from "vitest";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { breakScore, mutateSeeds, healFailure, runChaos, triageNode, SEEDS, TRIAGE_CATEGORIES } from "../runner/chaos";
import { stripTags } from "../runner/text";
import type { Case, CaseResult } from "../runner/types";

const tmp = () => mkdtempSync(join(tmpdir(), "sbl-chaos-"));

function wavSine(n = 22050, sampleRate = 22050): Buffer {
  const dataSize = n * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.4 * 32767), 44 + i * 2);
  return buf;
}

const baseResult: CaseResult = {
  caseId: "x", title: "x", dimension: "tag-mechanics", verdict: "PASS", findings: [], status: 200, latencyMs: 100, warnings: [], humanVerdict: null,
};

describe("breakScore", () => {
  it("is 0 for a clean pass", () => expect(breakScore(baseResult)).toBe(0));
  it("scores a FAIL with WER and tag leak", () => {
    const s = breakScore({ ...baseResult, verdict: "FAIL", wer: 0.5, tagLeak: true });
    expect(s).toBeGreaterThanOrEqual(52);
  });
  it("scores a WARN word-drop around 14", () => {
    expect(breakScore({ ...baseResult, verdict: "WARN", wer: 0.17 })).toBe(14);
  });
  it("adds stall, leading silence and clipping points and caps at 100", () => {
    const s = breakScore({
      ...baseResult, verdict: "FAIL", wer: 1, tagLeak: true, warnings: ["w"], latencyMs: 20000, chars: 14,
      metrics: { durationSec: 1, rms: 0.2, peak: 1, clippingRatio: 0.2, silenceRatio: 0.1, leadingSilenceSec: 0.9, maxStallSec: 1.2, stallCount: 1 },
    });
    expect(s).toBe(100);
  });
});

describe("mutateSeeds", () => {
  it("keeps valid children and drops Flash-only voices, >500 chars and duplicates", async () => {
    const valid1 = { text: "<break time=\"2s\"/>**Pay ₹1,50,000 now**", language_code: "en-IN", speaker: "aparna_en_companion", trap: "compound", why: "w" };
    const valid2 = { text: "SQL on Koramangala <happy>ok</happy>", language_code: "en-IN", speaker: "aparna_en_companion", trap: "phonetic", why: "w" };
    const flashOnly = { text: "ନମସ୍କାର", language_code: "od-IN", speaker: "barsha_or_stories", trap: "voice", why: "w" };
    const tooLong = { text: "a".repeat(501), language_code: "en-IN", speaker: "aparna_en_companion", trap: "long", why: "w" };
    const client = { chat: async () => JSON.stringify({ children: [valid1, valid2, flashOnly, tooLong, valid1] }) } as never;
    const out = await mutateSeeds(client, { text: "seed", trap: "seed", score: 40, speaker: "aparna_en_companion", language_code: "en-IN" }, { children: 3 });
    expect(out).toHaveLength(2);
    expect(out.map((m) => m.trap)).toEqual(["compound", "phonetic"]);
  });

  it("reserves 1 slot for the deterministic converter pipeline when includeConverters is true", async () => {
    const client = {
      chat: async () =>
        JSON.stringify({
          children: [
            { text: "LLM child one", language_code: "en-IN", speaker: "aparna_en_companion", trap: "a", why: "" },
            { text: "LLM child two", language_code: "en-IN", speaker: "aparna_en_companion", trap: "b", why: "" },
            { text: "LLM child three", language_code: "en-IN", speaker: "aparna_en_companion", trap: "c", why: "" },
          ],
        }),
    } as never;
    const out = await mutateSeeds(
      client,
      { text: "Please listen carefully today", trap: "seed", score: 50, speaker: "aparna_en_companion", language_code: "en-IN" },
      { children: 3, includeConverters: true },
    );
    expect(out).toHaveLength(3);
    expect(out.filter((m) => m.trap.includes("converter-pipeline"))).toHaveLength(1);
    expect(out.filter((m) => !m.trap.includes("converter-pipeline"))).toHaveLength(2);
  });
});

describe("healFailure", () => {
  const before = {
    score: 50,
    result: { ...baseResult, caseId: "phonetic", verdict: "FAIL" as const },
  };
  // Not covered by baseline rules: a homograph the model mispronounces.
  const input = {
    caseId: "phonetic",
    text: "The lead singer will read the lead.",
    transcript: "The leed singer will reed the leed.",
    findings: [{ rule: "word-drop", severity: "FAIL" as const, message: "WER 0.43 > 0.25" }],
    language_code: "en-IN",
    speaker: "aparna_en_companion",
    before,
  };
  const goodRule = { type: "phonetic_map", map: { lead: "led" }, description: "respelling" };
  const fakeTts = async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(), codec: "wav", requestId: "r1" });
  const fakeStt = async () => ({ ok: true, transcript: "The led singer will read the led.", languageCode: "en-IN" });

  it("appends a verified auto rule and returns before/after scores", async () => {
    const autoPath = join(tmp(), "auto.json");
    const outDir = tmp();
    const client = { chat: async () => JSON.stringify({ rule: goodRule }), tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, input, autoPath, { outDir });
    expect(res.rule).not.toBeNull();
    expect(res.rule?.id).toMatch(/^auto-/);
    expect(res.after?.score).toBeLessThan(before.score);
    expect(res.after?.audioFile).toBeTruthy();
    expect(existsSync(join(outDir, res.after!.audioFile!))).toBe(true);
    const saved = JSON.parse(readFileSync(autoPath, "utf8"));
    expect(saved.rules).toHaveLength(1);
  });

  it("marks a baseline-covered break as covered instead of appending a dead auto rule", async () => {
    const autoPath = join(tmp(), "auto.json");
    const outDir = tmp();
    const coveredInput = {
      ...input,
      caseId: "tag-ssml",
      text: '<break time="1s"/>Wait for it.',
      transcript: "Less than break time equals 1 s by greater than wait for it.",
    };
    const client = { chat: async () => JSON.stringify({ rule: { type: "regex_replace", pattern: "<break[^>]*>", flags: "gi", replacement: "... " } }), tts: fakeTts, stt: async () => ({ ok: true, transcript: "Wait for it.", languageCode: "en-IN" }) } as never;
    const res = await healFailure(client, coveredInput, autoPath, { outDir });
    expect(res.rule).toBeNull();
    expect(res.coveredBy).toContain("ssml-break");
    expect(res.after?.score).toBeLessThan(before.score);
    expect(existsSync(autoPath)).toBe(false);
  });

  it("rejects a rule that changes a golden sentence", async () => {
    const autoPath = join(tmp(), "auto.json");
    const client = { chat: async () => JSON.stringify({ rule: { type: "regex_replace", pattern: "train", flags: "g", replacement: "bus" } }), tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, input, autoPath, { outDir: tmp(), maxAttempts: 1 });
    expect(res.rule).toBeNull();
    expect(res.reason).toMatch(/golden/i);
    expect(existsSync(autoPath)).toBe(false);
  });

  it("rejects a rule that removes a valid tag", async () => {
    const autoPath = join(tmp(), "auto.json");
    const client = { chat: async () => JSON.stringify({ rule: { type: "regex_replace", pattern: "<whisper>", flags: "g", replacement: "" } }), tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, { ...input, caseId: "w", text: "<whisper>Don't make a sound. They're right outside." }, autoPath, { outDir: tmp(), maxAttempts: 1 });
    expect(res.rule).toBeNull();
    expect(res.reason).toMatch(/golden|valid tags/i);
  });

  it("rejects a rule that does not change the production-shielded text", async () => {
    const autoPath = join(tmp(), "auto.json");
    const client = { chat: async () => JSON.stringify({ rule: { type: "regex_replace", pattern: "zzzz", flags: "g", replacement: "y" } }), tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, input, autoPath, { outDir: tmp(), maxAttempts: 1 });
    expect(res.rule).toBeNull();
    expect(res.reason).toMatch(/does not change/i);
  });

  it("rejects a rule when the after score is not lower", async () => {
    const autoPath = join(tmp(), "auto.json");
    const client = { chat: async () => JSON.stringify({ rule: goodRule }), tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, { ...input, before: { score: 0, result: before.result } }, autoPath, { outDir: tmp(), maxAttempts: 1 });
    expect(res.rule).toBeNull();
    expect(res.reason).toMatch(/not lower/i);
  });

  it("rejects a rule when STT fails or returns an empty transcript", async () => {
    const autoPath = join(tmp(), "auto.json");
    const failing = { chat: async () => JSON.stringify({ rule: goodRule }), tts: fakeTts, stt: async () => ({ ok: false, error: "HTTP 500" }) } as never;
    const res = await healFailure(failing, input, autoPath, { outDir: tmp(), maxAttempts: 1 });
    expect(res.rule).toBeNull();
    expect(res.reason).toMatch(/STT failed/i);
    expect(existsSync(autoPath)).toBe(false);
    const empty = { chat: async () => JSON.stringify({ rule: goodRule }), tts: fakeTts, stt: async () => ({ ok: true, transcript: "   ", languageCode: "en-IN" }) } as never;
    const res2 = await healFailure(empty, input, autoPath, { outDir: tmp(), maxAttempts: 1 });
    expect(res2.rule).toBeNull();
    expect(res2.reason).toMatch(/STT failed/i);
  });

  it("rejects a healed clip longer than 29s", async () => {
    const autoPath = join(tmp(), "auto.json");
    const longTts = async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(22050 * 30), codec: "wav", requestId: "r1" });
    const client = { chat: async () => JSON.stringify({ rule: goodRule }), tts: longTts, stt: fakeStt } as never;
    const res = await healFailure(client, input, autoPath, { outDir: tmp(), maxAttempts: 1 });
    expect(res.rule).toBeNull();
    expect(res.reason).toMatch(/29s/i);
  });

  it("ignores a model-supplied id that would overwrite an existing rule", async () => {
    const autoPath = join(tmp(), "auto.json");
    writeFileSync(autoPath, JSON.stringify({ version: 1, rules: [{ id: "auto-keep-me", type: "verbalize_inr" }] }));
    const client = { chat: async () => JSON.stringify({ rule: { ...goodRule, id: "auto-keep-me" } }), tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, input, autoPath, { outDir: tmp() });
    expect(res.rule?.id).not.toBe("auto-keep-me");
    const saved = JSON.parse(readFileSync(autoPath, "utf8"));
    expect(saved.rules.find((r: { id: string }) => r.id === "auto-keep-me").type).toBe("verbalize_inr");
    expect(saved.rules).toHaveLength(2);
  });

  it("retries once after invalid JSON", async () => {
    const autoPath = join(tmp(), "auto.json");
    const chat = vi.fn().mockResolvedValueOnce("not json at all").mockResolvedValueOnce(JSON.stringify({ rule: goodRule }));
    const client = { chat, tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, input, autoPath, { outDir: tmp() });
    expect(chat).toHaveBeenCalledTimes(2);
    expect(res.rule).not.toBeNull();
  });
});

describe("triageNode", () => {
  it("classifies severity and category with Prism", async () => {
    const client = { prism: async () => ({ severity: { type: "score", score: 3, confidence: 0.8 }, category: { type: "choice", choice: "markup", confidence: 0.9 } }) } as never;
    const t = await triageNode(client, { text: "<break/>Hi", result: baseResult });
    expect(t).toEqual({ severity: 3, severityLabel: "major", category: "markup", confidence: 0.9 });
  });
  it("returns null when Prism fails", async () => {
    const client = { prism: async () => { throw new Error("boom"); } } as never;
    expect(await triageNode(client, { text: "x", result: baseResult })).toBeNull();
  });
});

describe("runChaos", () => {
  it("runs gen 0 seeds, expands all seeds in gen 1, then topK, and writes latest.json", async () => {
    let n = 0;
    const client = {
      chat: async () => JSON.stringify({ children: [
        { text: `Child A ${n++} <break time="1s"/>`, language_code: "en-IN", speaker: "aparna_en_companion", trap: "markup", why: "" },
        { text: `Child B ${n++} **bold**`, language_code: "en-IN", speaker: "aparna_en_companion", trap: "markdown", why: "" },
      ] }),
      tts: async (req: { text: string }) => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(), codec: "wav", requestId: "r" }),
      stt: async (buf: Buffer) => ({ ok: true, transcript: "hello world", languageCode: "en-IN" }),
    } as never;
    const seeds: Case[] = [
      { id: "s1", dimension: "limits", title: "s1", text: "hello world", language_code: "en-IN", speaker: "aparna_en_companion" },
      { id: "s2", dimension: "limits", title: "s2", text: "hello world", language_code: "en-IN", speaker: "aparna_en_companion" },
    ];
    const dir = tmp();
    const run = await runChaos(client, { outDir: dir, seeds, children: 2, topK: 1, generations: 2 });
    expect(run.nodes).toHaveLength(8);
    expect(run.nodes.filter((x) => x.generation === 0)).toHaveLength(2);
    expect(run.nodes.filter((x) => x.generation === 1)).toHaveLength(4);
    expect(run.nodes.filter((x) => x.generation === 2)).toHaveLength(2);
    expect(run.nodes.find((x) => x.generation === 1)?.parentId).toMatch(/^s[12]$/);
    expect(existsSync(join(dir, "chaos", "latest.json"))).toBe(true);
    expect(SEEDS).toHaveLength(9);
  });

  it("includes the Sound-Alike & Disambiguation seed and triage category", () => {
    const soundAlike = SEEDS.find((s) => s.id === "trap-sound-alike");
    expect(soundAlike).toBeDefined();
    expect(soundAlike?.title).toBe("Sound-Alike & Disambiguation");
    expect(soundAlike?.dimension).toBe("mutations");
    expect(TRIAGE_CATEGORIES.sound_alike).toBe("Sound-alike / phonetic collisions");
  });
});
