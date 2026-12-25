import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SarvamAIClient } from "sarvamai";
import type { SttOutcome, TtsOutcome, TtsRequest } from "./types";

const API_BASE = "https://api.sarvam.ai";
const RETRYABLE = new Set([429, 503, 504]);

export interface TtsApiResult {
  audios?: (string | null)[];
  request_id?: string;
  warnings?: string[] | null;
  status?: number;
  error?: string;
  retryAfterMs?: number;
}

export type TtsImpl = (req: TtsRequest) => Promise<TtsApiResult>;

export interface SarvamClientOptions {
  apiKey: string;
  ttsModel: string;
  outDir?: string;
  fetchImpl?: typeof fetch;
  ttsImpl?: TtsImpl;
  sleep?: (ms: number) => Promise<void>;
  sttTimeoutMs?: number;
}

interface SdkErrorShape {
  statusCode?: number;
  status?: number;
  message?: string;
  requestId?: string;
  body?: { error?: { message?: string }; detail?: string };
  rawResponse?: { headers?: { get?: (name: string) => string | null } };
}

/** Turns an SDK/HTTP error into a clean, single-line outcome without the raw response body. */
export function toTtsError(e: unknown): { status: number; error: string; requestId?: string; retryAfterMs?: number } {
  const err = e as SdkErrorShape;
  const status = err.statusCode ?? err.status ?? 500;
  const bodyMessage = err.body?.error?.message ?? err.body?.detail;
  const firstLine = (err.message ?? String(e)).split("\n")[0];
  const error = (bodyMessage ?? firstLine).replace(/\s+/g, " ").trim();
  let retryAfterMs: number | undefined;
  const header = err.rawResponse?.headers?.get?.("retry-after");
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) retryAfterMs = seconds * 1000;
  }
  return { status, error, requestId: err.requestId, retryAfterMs };
}

function defaultTtsImpl(apiKey: string): TtsImpl {
  const client = new SarvamAIClient({ apiSubscriptionKey: apiKey, timeoutInSeconds: 90 });
  return async (req) => {
    try {
      const res = await client.textToSpeech.convert(req);
      return { audios: res.audios, request_id: res.request_id, warnings: res.warnings ?? [] };
    } catch (e: unknown) {
      return toTtsError(e);
    }
  };
}

/** Strict base64 decode: rejects non-strings, bad padding/alphabet, and non-canonical input. */
export function decodeBase64Audio(value: unknown): Buffer | null {
  if (typeof value !== "string") return null;
  const s = value.replace(/\s+/g, "");
  if (s.length === 0 || s.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  const buf = Buffer.from(s, "base64");
  if (buf.length === 0) return null;
  if (buf.toString("base64") !== s) return null;
  return buf;
}

export class SarvamClient {
  private readonly apiKey: string;
  private readonly ttsModel: string;
  private readonly outDir: string;
  private readonly fetchImpl: typeof fetch;
  private readonly ttsImpl: TtsImpl;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly sttTimeoutMs: number;

  constructor(opts: SarvamClientOptions) {
    this.apiKey = opts.apiKey;
    this.ttsModel = opts.ttsModel;
    this.outDir = opts.outDir ?? "out";
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.ttsImpl = opts.ttsImpl ?? defaultTtsImpl(opts.apiKey);
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.sttTimeoutMs = opts.sttTimeoutMs ?? 30_000;
  }

  private log(entry: Record<string, unknown>): void {
    mkdirSync(this.outDir, { recursive: true });
    appendFileSync(join(this.outDir, "calls.jsonl"), JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n");
  }

  private cacheKey(req: TtsRequest): string {
    const settings = JSON.stringify({
      pace: req.pace,
      pitch: req.pitch,
      loudness: req.loudness,
      speech_sample_rate: req.speech_sample_rate,
      output_audio_codec: req.output_audio_codec,
    });
    return createHash("sha256")
      .update(`${this.ttsModel}|${req.text}|${req.language_code}|${req.speaker ?? ""}|${settings}`)
      .digest("hex");
  }

  async tts(req: TtsRequest): Promise<TtsOutcome> {
    const key = this.cacheKey(req);
    const cachePath = join(this.outDir, "cache", `${key}.json`);
    const codec = req.output_audio_codec ?? "wav";

    if (existsSync(cachePath)) {
      try {
        const cached = JSON.parse(readFileSync(cachePath, "utf8")) as { audioBase64: string; requestId?: string; warnings: string[]; latencyMs?: number };
        const audio = decodeBase64Audio(cached.audioBase64);
        if (audio) {
          const cachedLatency = cached.latencyMs ?? 0;
          this.log({ kind: "tts", requestId: cached.requestId, warnings: cached.warnings, latencyMs: cachedLatency, chars: req.text.length, voice: req.speaker, language: req.language_code, status: 200, cached: true });
          return { ok: true, status: 200, requestId: cached.requestId, warnings: cached.warnings ?? [], audio, codec, latencyMs: cachedLatency };
        }
      } catch {
        // corrupt cache entry: fall through and re-fetch
      }
    }

    const fullReq = { ...req, model: this.ttsModel } as TtsRequest;
    let last: TtsOutcome = { ok: false, status: 0, warnings: [], latencyMs: 0, error: "no attempt" };

    for (let attempt = 0; attempt <= 3; attempt++) {
      const started = Date.now();
      let result: TtsApiResult;
      try {
        result = await this.ttsImpl(fullReq);
      } catch (e: unknown) {
        result = toTtsError(e);
      }
      const latencyMs = Date.now() - started;
      const warnings = result.warnings ?? [];
      const status = result.status ?? 200;

      if (result.audios && result.audios.length > 0) {
        const audio = decodeBase64Audio(result.audios[0]);
        if (audio) {
          mkdirSync(join(this.outDir, "cache"), { recursive: true });
          writeFileSync(cachePath, JSON.stringify({ audioBase64: audio.toString("base64"), requestId: result.request_id, warnings, latencyMs }));
          this.log({ kind: "tts", requestId: result.request_id, warnings, latencyMs, chars: req.text.length, voice: req.speaker, language: req.language_code, status, cached: false });
          return { ok: true, status, requestId: result.request_id, warnings, audio, codec, latencyMs };
        }
        last = { ok: false, status, requestId: result.request_id, warnings, latencyMs, error: "invalid base64 audio" };
      } else if (result.audios) {
        last = { ok: false, status, requestId: result.request_id, warnings, latencyMs, error: "empty audios array" };
      } else {
        last = { ok: false, status, requestId: result.request_id, warnings, latencyMs, error: result.error ?? `HTTP ${status}` };
      }

      if (RETRYABLE.has(status) && attempt < 3) {
        await this.sleep(result.retryAfterMs ?? 500 * 2 ** attempt);
        continue;
      }
      break;
    }

    this.log({ kind: "tts", requestId: last.requestId, warnings: last.warnings, latencyMs: last.latencyMs, chars: req.text.length, voice: req.speaker, language: req.language_code, status: last.status, cached: false, error: last.error });
    return last;
  }

  async stt(audio: Buffer, filename = "clip.wav"): Promise<SttOutcome> {
    try {
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(audio)], { type: "audio/wav" }), filename);
      form.append("model", "saaras:v4");
      form.append("mode", "transcribe");
      const res = await this.fetchImpl(`${API_BASE}/speech-to-text`, {
        method: "POST",
        headers: { "api-subscription-key": this.apiKey },
        body: form,
        signal: AbortSignal.timeout(this.sttTimeoutMs),
      });
      const json = (await res.json().catch(() => ({}))) as { transcript?: string; language_code?: string | null; error?: { message?: string } };
      const out: SttOutcome = res.ok
        ? { ok: true, transcript: json.transcript ?? "", languageCode: json.language_code ?? null }
        : { ok: false, error: json.error?.message ?? `HTTP ${res.status}` };
      this.log({ kind: "stt", status: res.status, ok: out.ok });
      return out;
    } catch (e: unknown) {
      const out: SttOutcome = { ok: false, error: e instanceof Error ? e.message : String(e) };
      this.log({ kind: "stt", status: 0, ok: false, error: out.error });
      return out;
    }
  }

  async translate(
    input: string,
    targetLanguageCode: string,
    sourceLanguageCode = "en-IN",
  ): Promise<{ ok: boolean; text?: string; error?: string }> {
    try {
      const res = await this.fetchImpl(`${API_BASE}/translate`, {
        method: "POST",
        headers: { "api-subscription-key": this.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          input,
          source_language_code: sourceLanguageCode,
          target_language_code: targetLanguageCode,
          model: "mayura:v1",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { translated_text?: string; error?: { message?: string } };
      const out = res.ok
        ? { ok: true, text: json.translated_text ?? "" }
        : { ok: false, error: json.error?.message ?? `HTTP ${res.status}` };
      this.log({ kind: "translate", status: res.status, ok: out.ok, target: targetLanguageCode });
      return out;
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async chat(messages: { role: "system" | "user" | "assistant"; content: string }[]): Promise<string> {
    const res = await this.fetchImpl(`${API_BASE}/v2/chat/completions`, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "sarvam-105b", messages }),
    });
    if (!res.ok) throw new Error(`chat failed: HTTP ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    this.log({ kind: "chat", status: res.status, ok: true });
    return json.choices?.[0]?.message?.content ?? "";
  }

  async prism(state: string, questions: Record<string, unknown>): Promise<Record<string, { type: string; [k: string]: unknown }>> {
    const res = await this.fetchImpl(`${API_BASE}/v2/systemone`, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "sarvam-prism", state, questions }),
    });
    if (!res.ok) throw new Error(`prism failed: HTTP ${res.status}`);
    const json = (await res.json()) as { answers?: Record<string, { type: string; [k: string]: unknown }> };
    this.log({ kind: "prism", status: res.status, ok: true });
    return json.answers ?? {};
  }
}
