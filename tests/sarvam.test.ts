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
  it("dictate posts multipart to /v2/dictate and returns transcript + finished text", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          transcript: "Ah, ah, no.",
          text: "No.",
          language_code: "en-IN",
          corrections: [],
          degraded: null,
          model: "dictate-v1-2026-11-11",
        }),
        { status: 200 },
      ),
    );
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), fetchImpl: fetchImpl as unknown as typeof fetch });
    const out = await c.dictate(Buffer.from("RIFF...."), "clip.wav", { languageCode: "en-IN", mode: "codemix" });
    expect(out.ok).toBe(true);
    expect(out.transcript).toBe("Ah, ah, no.");
    expect(out.text).toBe("No.");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.sarvam.ai/v2/dictate");
    const form = init.body as FormData;
    expect(form.get("language_code")).toBe("en-IN");
    expect(form.get("mode")).toBe("codemix");
  });
  it("parseDocument submits, polls and returns blocks in reading order", async () => {
    let call = 0;
    const fetchImpl = vi.fn(async (url: string) => {
      call++;
      if (call === 1) return new Response(JSON.stringify({ job_id: "job_1", status: "pending" }), { status: 201 });
      if (url.endsWith("/status")) return new Response(JSON.stringify({ status: "completed" }), { status: 200 });
      return new Response(
        JSON.stringify({
          documents: [
            {
              page_count: 1,
              pages: [
                {
                  page_num: 1,
                  blocks: [
                    { text: "Second", layout_tag: "paragraph", reading_order: 2 },
                    { text: "First", layout_tag: "headline", reading_order: 1 },
                  ],
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    });
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), fetchImpl: fetchImpl as unknown as typeof fetch, sleep: async () => {} });
    const out = await c.parseDocument(Buffer.from("%PDF-1.4"), "doc.pdf", { language: "en-IN", pollMs: 1 });
    expect(out.ok).toBe(true);
    expect(out.pages).toBe(1);
    expect(out.blocks?.map((b) => b.text)).toEqual(["First", "Second"]);
    expect(String(fetchImpl.mock.calls[0][0])).toBe("https://api.sarvam.ai/doc-ai/v1/job/parse");
    expect(String(fetchImpl.mock.calls[1][0])).toBe("https://api.sarvam.ai/doc-ai/v1/job/job_1/status");
    expect(String(fetchImpl.mock.calls[2][0])).toBe("https://api.sarvam.ai/doc-ai/v1/job/job_1/results");
  });
  it("chatWith sends model, response_format and reasoning_effort", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 }));
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), fetchImpl: fetchImpl as unknown as typeof fetch });
    const out = await c.chatWith("deepseekv4.1-flash-1214", [{ role: "user", content: "hi" }], {
      responseFormat: { type: "json_object" },
      reasoningEffort: "none",
      maxTokens: 100,
    });
    expect(out).toBe('{"ok":true}');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.sarvam.ai/v2/chat/completions");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("deepseekv4.1-flash-1214");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.reasoning_effort).toBe("none");
    expect(body.max_tokens).toBe(100);
  });
  it("dubbing helpers call the right endpoints and headers", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/dubbing/jobs")) {
        return new Response(JSON.stringify({ data: { job_id: "dub_1", upload_url: "https://upload.example/u" } }), { status: 200 });
      }
      if (url === "https://upload.example/u") return new Response("", { status: 201 });
      if (url.endsWith("/start")) return new Response("{}", { status: 200 });
      if (url.includes("/live-status")) return new Response(JSON.stringify({ data: { status: "completed", progress: 100, current_step_label: "Done" } }), { status: 200 });
      if (url.includes("/export-status")) {
        return new Response(
          JSON.stringify({ data: { exports: [{ target_language: "hi-IN", export_type: "audio", status: "completed", download_url: "https://dl/a.wav" }] } }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    });
    const c = new SarvamClient({ apiKey: "k", ttsModel: "m", outDir: tmp(), fetchImpl: fetchImpl as unknown as typeof fetch });
    const created = await c.createDub({ srcLang: "en-IN", targetLangs: ["hi-IN"], exportOptions: ["audio", "srt"], jobName: "x" });
    expect(created).toEqual({ ok: true, jobId: "dub_1", uploadUrl: "https://upload.example/u" });
    const createBody = JSON.parse(String((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(createBody.src_lang).toBe("en-IN");
    expect(createBody.target_langs).toEqual(["hi-IN"]);
    expect(createBody.editor_flow).toBeUndefined();
    expect(await c.uploadDub("https://upload.example/u", Buffer.from("abc"), "audio/wav")).toEqual({ ok: true });
    const uploadInit = (fetchImpl.mock.calls[1] as unknown as [string, RequestInit])[1];
    expect((uploadInit.headers as Record<string, string>)["x-ms-blob-type"]).toBe("BlockBlob");
    expect((uploadInit.headers as Record<string, string>)["api-subscription-key"]).toBeUndefined();
    expect(await c.startDub("dub_1")).toEqual({ ok: true });
    const st = await c.getDubStatus("dub_1");
    expect(st.status).toBe("completed");
    const ex = await c.getDubExports("dub_1");
    expect(ex.exports?.[0]).toEqual({ targetLanguage: "hi-IN", exportType: "audio", status: "completed", downloadUrl: "https://dl/a.wav" });
  });
});
