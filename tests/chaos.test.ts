import { describe, it, expect, vi } from "vitest";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { breakScore, mutateSeeds, healFailure, runChaos, SEEDS } from "../runner/chaos";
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
});

describe("healFailure", () => {
  const before = {
    score: 50,
    result: { ...baseResult, caseId: "tag-ssml", verdict: "FAIL" as const },
  };
  const input = {
    caseId: "tag-ssml",
    text: '<break time="1s"/>Wait for it.',
    transcript: "Less than break time equals 1 s by greater than wait for it.",
    findings: [{ rule: "word-drop", severity: "FAIL" as const, message: "WER 3.33 > 0.25" }],
    language_code: "en-IN",
    speaker: "aparna_en_companion",
    before,
  };
  const goodRule = { type: "regex_replace", pattern: "<break[^>]*>", flags: "gi", replacement: "... ", description: "strip break" };
  const fakeTts = async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(), codec: "wav", requestId: "r1" });
  const fakeStt = async () => ({ ok: true, transcript: "Wait for it.", languageCode: "en-IN" });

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
    expect(res.reason).toMatch(/valid tags/i);
  });

  it("rejects a rule that does not change the original text", async () => {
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

  it("retries once after invalid JSON", async () => {
    const autoPath = join(tmp(), "auto.json");
    const chat = vi.fn().mockResolvedValueOnce("not json at all").mockResolvedValueOnce(JSON.stringify({ rule: goodRule }));
    const client = { chat, tts: fakeTts, stt: fakeStt } as never;
    const res = await healFailure(client, input, autoPath, { outDir: tmp() });
    expect(chat).toHaveBeenCalledTimes(2);
    expect(res.rule).not.toBeNull();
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
    expect(SEEDS).toHaveLength(8);
  });
});
