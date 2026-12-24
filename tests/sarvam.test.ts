import { describe, it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SarvamClient } from "../runner/sarvam";

const tmp = () => mkdtempSync(join(tmpdir(), "sbl-"));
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
    const dir = tmp();
    const c = new SarvamClient({ apiKey: "secret-key", ttsModel: "secret-model", outDir: dir, ttsImpl: okTts });
    await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    const log = readFileSync(join(dir, "calls.jsonl"), "utf8");
    expect(log).not.toContain("secret-model");
    expect(log).not.toContain("secret-key");
  });
  it("cache hit preserves the original latency", async () => {
    const dir = tmp();
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: dir, ttsImpl: okTts });
    const first = await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    const second = await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    expect(second.latencyMs).toBe(first.latencyMs);
  });
  it("treats 200 with empty audios as a failure", async () => {
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), ttsImpl: async () => ({ audios: [], request_id: "r", warnings: [] }) });
    const out = await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    expect(out.ok).toBe(false);
    expect(out.status).toBe(200);
  });
  it("stt posts multipart and returns transcript + detected language", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ transcript: "hello", language_code: "en-IN" }), { status: 200 }));
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), fetchImpl: fetchImpl as unknown as typeof fetch });
    const out = await c.stt(Buffer.from("RIFF...."), "clip.wav");
    expect(out).toEqual({ ok: true, transcript: "hello", languageCode: "en-IN" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    expect((init.headers as Record<string, string>)["api-subscription-key"]).toBe("k");
  });
});
