import { describe, it, expect } from "vitest";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSuite, summarize, applyHumanVerdict } from "../runner/run";
import type { Case, CaseResult, RunResult } from "../runner/types";

const tmp = () => mkdtempSync(join(tmpdir(), "sbl-run-"));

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
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5 * 32767), 44 + i * 2);
  return buf;
}

const c1: Case = { id: "c1", dimension: "limits", title: "hello", text: "hello world", language_code: "en-IN", speaker: "aparna_en_companion" };
const c2: Case = { id: "c2", dimension: "limits", title: "hello again", text: "hello world", language_code: "en-IN", speaker: "aparna_en_companion" };

const fakeClient = () =>
  ({
    tts: async (req: { text: string }) => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(), requestId: "r_" + req.text.slice(0, 4) }),
    stt: async () => ({ ok: true, transcript: "hello world", languageCode: "en-IN" }),
  }) as never;

function sampleRun(): RunResult {
  const cases: CaseResult[] = [
    { caseId: "c1", title: "hello", dimension: "limits", verdict: "PASS", findings: [], status: 200, latencyMs: 100, warnings: [], humanVerdict: null },
  ];
  return { runId: "run1", startedAt: "2026-12-25T00:00:00.000Z", finishedAt: "2026-12-25T00:01:00.000Z", suiteVersion: "1.0.0", cases, summary: summarize(cases) };
}

describe("runSuite", () => {
  it("runs every case, writes run JSON, and summarizes", async () => {
    const dir = tmp();
    const run = await runSuite(fakeClient(), { suite: [c1, c2], outDir: dir, concurrency: 1 });
    expect(run.cases).toHaveLength(2);
    expect(run.summary.total).toBe(2);
    expect(existsSync(join(dir, "runs", run.runId + ".json"))).toBe(true);
  });
  it("applyHumanVerdict stores the verdict and timestamp", () => {
    const run = sampleRun();
    const next = applyHumanVerdict(run, run.cases[0].caseId, "confirmed");
    expect(next.cases[0].humanVerdict).toBe("confirmed");
    expect(next.cases[0].reviewedAt).toBeTruthy();
  });
  it("records a WARN instead of crashing when a non-WAV clip cannot be decoded", async () => {
    const client = { tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: Buffer.from("garbage"), codec: "mp3" }), stt: async () => ({ ok: true, transcript: "x", languageCode: "en-IN" }) } as never;
    const run = await runSuite(client, { suite: [{ ...c1, settings: { output_audio_codec: "mp3" } }], outDir: tmp(), concurrency: 1 });
    expect(run.cases[0].findings.some((f) => f.rule === "audio-decode")).toBe(true);
    expect(run.cases[0].verdict).not.toBe("PASS");
  });
  it("records a FAIL runner-error instead of rejecting when the client throws", async () => {
    const client = { tts: async () => { throw new Error("boom 20261224_50d0db14-65c4-41bb-9cc4-88269a1a17e7"); }, stt: async () => ({ ok: true }) } as never;
    const run = await runSuite(client, { suite: [c1], outDir: tmp(), concurrency: 1 });
    expect(run.cases[0].verdict).toBe("FAIL");
    expect(run.cases[0].findings[0].rule).toBe("runner-error");
    expect(run.cases[0].findings[0].message).not.toContain("20261224_50d0db14");
  });
  it("skips STT for clips longer than 29s and records stt-skipped-long", async () => {
    let sttCalls = 0;
    const client = {
      tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 100, audio: wavSine(22050 * 30), requestId: "r1" }),
      stt: async () => { sttCalls++; return { ok: true, transcript: "hello world", languageCode: "en-IN" }; },
    } as never;
    const run = await runSuite(client, { suite: [c1], outDir: tmp(), concurrency: 1 });
    expect(sttCalls).toBe(0);
    expect(run.cases[0].findings.some((f) => f.rule === "stt-skipped-long")).toBe(true);
  });
});
