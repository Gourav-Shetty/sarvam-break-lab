import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateScript, buildShowcase, type ShowcaseScript } from "../runner/showcase";
import { TAGS } from "../runner/text";

const script = JSON.parse(readFileSync("data/showcase-script.json", "utf8")) as ShowcaseScript;
const tmp = () => mkdtempSync(join(tmpdir(), "sbl-showcase-"));

function wavSine(seconds = 1, sampleRate = 22050): Buffer {
  const n = seconds * sampleRate;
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

describe("showcase script", () => {
  it("validates: 2 voices, all 6 scene tags, every line <= 500 chars", () => {
    expect(validateScript(script)).toEqual([]);
    expect(new Set(script.lines.map((l) => l.speaker)).size).toBe(2);
    const used = new Set(script.lines.flatMap((l) => l.tags));
    for (const t of ["<fear>", "<whisper>", "<happy>", "[LAUGH]", "[SIGH]", "<shout>"]) expect(used.has(t)).toBe(true);
    for (const l of script.lines) expect(l.text.length).toBeLessThanOrEqual(500);
    for (const l of script.lines) for (const t of l.tags) expect((TAGS as readonly string[]).includes(t)).toBe(true);
  });
});

describe("buildShowcase", () => {
  it("generates takes per line, rejects a take with warnings, picks the clean take, and returns monotonic captions", async () => {
    let call = 0;
    const client = {
      tts: async () => {
        call++;
        // second take of the first line carries a warning
        return call === 2
          ? { ok: true, status: 200, warnings: ["tag changed"], latencyMs: 10, audio: wavSine(), codec: "wav", requestId: "r_warn" }
          : { ok: true, status: 200, warnings: [], latencyMs: 10, audio: wavSine(), codec: "wav", requestId: `r_${call}` };
      },
      stt: async () => ({ ok: true, transcript: "clean transcript", languageCode: "hi-IN" }),
    } as never;
    const dir = tmp();
    const result = await buildShowcase(client, script, { takes: 2, outDir: dir });
    expect(result.lines).toHaveLength(script.lines.length);
    expect(result.lines[0].takes).toHaveLength(2);
    expect(result.lines[0].takes[1].warnings).toEqual(["tag changed"]);
    expect(result.lines[0].chosenTake).toBe(0);
    expect(result.lines[0].reason).toMatch(/clean/i);
    for (let i = 1; i < result.captions.length; i++) {
      expect(result.captions[i].start).toBeGreaterThanOrEqual(result.captions[i - 1].end);
    }
    const expected = script.lines.length * 1 + (script.lines.length - 1) * 0.25;
    expect(result.durationSec).toBeCloseTo(expected, 1);
    expect(existsSync(join(dir, result.audioFile))).toBe(true);
  });
});
