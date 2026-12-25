import { describe, it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SarvamClient, toTtsError, decodeBase64Audio } from "../runner/sarvam";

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
  it("treats invalid base64 audio as a failure", async () => {
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), ttsImpl: async () => ({ audios: ["not valid base64!!!"], request_id: "r", warnings: [] }) });
    const out = await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    expect(out.ok).toBe(false);
    expect(out.error).toMatch(/base64/i);
  });
  it("treats a null audio element as a failure without throwing", async () => {
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), ttsImpl: async () => ({ audios: [null], request_id: "r", warnings: [] }) });
    const out = await c.tts({ text: "hi", language_code: "en-IN", speaker: "aparna_en_companion" });
    expect(out.ok).toBe(false);
  });
  it("ignores a corrupt cache entry and re-fetches", async () => {
    const dir = tmp();
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: dir, ttsImpl: okTts });
    const req = { text: "hi", language_code: "en-IN" as const, speaker: "aparna_en_companion" as const };
    await c.tts(req);
    const cacheDir = join(dir, "cache");
    const { readdirSync } = await import("node:fs");
    const [cacheFile] = readdirSync(cacheDir);
    writeFileSync(join(cacheDir, cacheFile), "{not json");
    const out = await c.tts(req);
    expect(out.ok).toBe(true);
  });
  it("toTtsError extracts a clean message, request id and Retry-After", () => {
    const err = {
      statusCode: 400,
      requestId: "req_abc",
      message: "Bad request\nStatus code: 400\nBody: {\"error\":{\"message\":\"Text must contain...\",\"request_id\":\"20261224_x\"}}",
      body: { error: { message: "Text must contain at least one character." } },
      rawResponse: { headers: { get: (name: string) => (name === "retry-after" ? "2" : null) } },
    };
    const out = toTtsError(err);
    expect(out.status).toBe(400);
    expect(out.error).toBe("Text must contain at least one character.");
    expect(out.requestId).toBe("req_abc");
    expect(out.retryAfterMs).toBe(2000);
  });
  it("decodeBase64Audio rejects malformed input", () => {
    expect(decodeBase64Audio("not valid base64!!!")).toBeNull();
    expect(decodeBase64Audio(null)).toBeNull();
    expect(decodeBase64Audio(Buffer.from("RIFF....").toString("base64"))).not.toBeNull();
  });
  it("stt times out and returns ok:false instead of hanging", async () => {
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), fetchImpl: fetchImpl as unknown as typeof fetch, sttTimeoutMs: 20 });
    const out = await c.stt(Buffer.from("RIFF...."), "clip.wav");
    expect(out.ok).toBe(false);
    expect(out.error).toMatch(/abort/i);
  });
  it("translate posts to /translate with mayura:v1 and returns translated_text", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ translated_text: "नमस्ते" }), { status: 200 }));
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), fetchImpl: fetchImpl as unknown as typeof fetch });
    const out = await c.translate("Hello", "hi-IN");
    expect(out).toEqual({ ok: true, text: "नमस्ते" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.sarvam.ai/translate");
    expect(JSON.parse(String(init.body)).model).toBe("mayura:v1");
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
