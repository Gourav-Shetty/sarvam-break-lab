import { describe, it, expect } from "vitest";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createImmunizeImpl } from "../server/immunize";
import type { ChaosRun } from "../runner/chaos";
import type { CaseResult } from "../runner/types";

const tmp = () => mkdtempSync(join(tmpdir(), "sbl-imm-"));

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

const result: CaseResult = {
  caseId: "node1", title: "homograph", dimension: "mutations", verdict: "FAIL", findings: [{ rule: "word-drop", severity: "FAIL", message: "WER 0.43" }],
  status: 200, latencyMs: 100, warnings: [], transcript: "The leed singer will reed the leed.", audioFile: "audio/run1/node1.wav", humanVerdict: null,
};

function makeLatest(dir: string): void {
  const run: ChaosRun = {
    runId: "run1", startedAt: "2026-12-25T00:00:00.000Z", finishedAt: "2026-12-25T00:01:00.000Z",
    nodes: [{ id: "node1", parentId: null, generation: 1, text: "The lead singer will read the lead.", language_code: "en-IN", speaker: "aparna_en_companion", trap: "homograph", score: 50, result }],
    summary: { total: 1, breaks: 1, maxScore: 50, byGeneration: [{ generation: 1, count: 1, maxScore: 50 }] },
  };
  mkdirSync(join(dir, "chaos", "audio", "run1"), { recursive: true });
  writeFileSync(join(dir, "chaos", "latest.json"), JSON.stringify(run));
  writeFileSync(join(dir, "chaos", "audio", "run1", "node1.wav"), wavSine());
}

const fakeClient = {
  chat: async () => JSON.stringify({ rule: { type: "phonetic_map", map: { lead: "led" } } }),
  tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(), codec: "wav", requestId: "r1" }),
  stt: async () => ({ ok: true, transcript: "The led singer will read the led.", languageCode: "en-IN" }),
} as never;

describe("createImmunizeImpl", () => {
  it("returns peaks and playable API audio paths for a live heal", async () => {
    const outDir = tmp();
    makeLatest(outDir);
    const impl = createImmunizeImpl({ client: fakeClient, outDir, publicDataDir: tmp(), autoRulesPath: join(tmp(), "auto.json") });
    const item = await impl("node1");
    expect(item.rule).not.toBeNull();
    expect(item.before.peaks).toHaveLength(60);
    expect(item.after.peaks).toHaveLength(60);
    expect(item.before.result.audioFile).toMatch(/^\/api\/chaos-audio\/run1\/node1\.wav$/);
    expect(item.after.result.audioFile).toMatch(/^\/api\/audio\/immunized\/.+\.wav$/);
    expect(item.after.score).toBeLessThan(item.before.score);
  });

  it("falls back to the committed public chaos.json on a fresh clone", async () => {
    const publicDataDir = tmp();
    const pub = {
      nodes: [{ id: "node1", text: "The lead singer will read the lead.", language_code: "en-IN", speaker: "aparna_en_companion", trap: "homograph", score: 50, peaks: new Array(60).fill(0.2), result: { ...result, audioFile: "audio/chaos/node1.mp3" } }],
      immunized: [],
    };
    writeFileSync(join(publicDataDir, "chaos.json"), JSON.stringify(pub));
    const impl = createImmunizeImpl({ client: fakeClient, outDir: tmp(), publicDataDir, autoRulesPath: join(tmp(), "auto.json") });
    const item = await impl("node1");
    expect(item.before.result.audioFile).toBe("audio/chaos/node1.mp3");
    expect(item.before.peaks).toHaveLength(60);
    expect(item.after.result.audioFile).toMatch(/^\/api\/audio\/immunized\//);
  });

  it("marks a baseline-covered node with coveredBy and no auto rule", async () => {
    const outDir = tmp();
    const run: ChaosRun = {
      runId: "run1", startedAt: "2026-12-25T00:00:00.000Z", finishedAt: "2026-12-25T00:01:00.000Z",
      nodes: [{ id: "ssml", parentId: null, generation: 0, text: '<break time="1s"/>Wait for it.', language_code: "en-IN", speaker: "aparna_en_companion", trap: "SSML", score: 60, result: { ...result, caseId: "ssml", audioFile: "audio/run1/ssml.wav" } }],
      summary: { total: 1, breaks: 1, maxScore: 60, byGeneration: [{ generation: 0, count: 1, maxScore: 60 }] },
    };
    mkdirSync(join(outDir, "chaos", "audio", "run1"), { recursive: true });
    writeFileSync(join(outDir, "chaos", "latest.json"), JSON.stringify(run));
    writeFileSync(join(outDir, "chaos", "audio", "run1", "ssml.wav"), wavSine());
    const client = { chat: async () => JSON.stringify({ rule: null }), tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(), codec: "wav", requestId: "r1" }), stt: async () => ({ ok: true, transcript: "Wait for it.", languageCode: "en-IN" }) } as never;
    const impl = createImmunizeImpl({ client, outDir, publicDataDir: tmp(), autoRulesPath: join(tmp(), "auto.json") });
    const item = await impl("ssml");
    expect(item.rule).toBeNull();
    expect(item.coveredBy).toContain("ssml-break");
    expect(item.after.result.audioFile).toMatch(/^\/api\/audio\/immunized\//);
  });

  it("throws node not found for an unknown case", async () => {
    const impl = createImmunizeImpl({ client: fakeClient, outDir: tmp(), publicDataDir: tmp(), autoRulesPath: join(tmp(), "auto.json") });
    await expect(impl("nope")).rejects.toThrow(/node not found/);
  });
});
