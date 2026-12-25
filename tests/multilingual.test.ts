import { describe, it, expect } from "vitest";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runMultilingual, INDIAN_LANGUAGES } from "../runner/multilingual";

const tmp = () => mkdtempSync(join(tmpdir(), "sbl-ml-"));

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

describe("multilingual expansion", () => {
  it("covers 10 Indian languages", () => {
    expect(INDIAN_LANGUAGES).toHaveLength(10);
    expect(new Set(INDIAN_LANGUAGES.map((l) => l.code)).size).toBe(10);
  });

  it("translates, shields, synthesizes and transcribes each language", async () => {
    const dir = tmp();
    const client = {
      translate: async (input: string, target: string) => ({ ok: true, text: `[${target}] ${input}` }),
      tts: async (req: { text: string }) => ({ ok: true, status: 200, warnings: [], latencyMs: 120, audio: wavSine(), codec: "wav", requestId: "r1" }),
      stt: async () => ({ ok: true, transcript: "transcript", languageCode: "hi-IN" }),
    } as never;
    const res = await runMultilingual(client, { outDir: dir, languages: INDIAN_LANGUAGES.slice(0, 2) });
    expect(res.items).toHaveLength(2);
    for (const it of res.items) {
      expect(it.ok).toBe(true);
      expect(it.shielded.startsWith("... ")).toBe(true);
      expect(it.audioFile).toBeTruthy();
      expect(existsSync(join(dir, it.audioFile!))).toBe(true);
    }
  });

  it("marks a language failed when translation fails", async () => {
    const client = {
      translate: async () => ({ ok: false, error: "HTTP 500" }),
      tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 0, audio: wavSine(), codec: "wav" }),
      stt: async () => ({ ok: true, transcript: "x", languageCode: "hi-IN" }),
    } as never;
    const res = await runMultilingual(client, { outDir: tmp(), languages: INDIAN_LANGUAGES.slice(0, 1) });
    expect(res.items[0].ok).toBe(false);
    expect(res.items[0].reason).toMatch(/500/);
  });
});
