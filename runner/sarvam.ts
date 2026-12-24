import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SarvamAIClient } from "sarvamai";
import type { SttOutcome, TtsOutcome, TtsRequest } from "./types";

const API_BASE = "https://api.sarvam.ai";
const RETRYABLE = new Set([429, 503, 504]);

export interface TtsApiResult {
  audios?: string[];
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
}

function defaultTtsImpl(apiKey: string): TtsImpl {
  const client = new SarvamAIClient({ apiSubscriptionKey: apiKey, timeoutInSeconds: 90 });
  return async (req) => {
    try {
      const res = await client.textToSpeech.convert(req);
      return { audios: res.audios, request_id: res.request_id, warnings: res.warnings ?? [] };
    } catch (e: unknown) {
      const err = e as { statusCode?: number; status?: number; message?: string };
      return { status: err.statusCode ?? err.status ?? 500, error: err.message ?? String(e) };
    }
  };
}

export class SarvamClient {
  private readonly apiKey: string;
  private readonly ttsModel: string;
  private readonly outDir: string;
  private readonly fetchImpl: typeof fetch;
  private readonly ttsImpl: TtsImpl;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(opts: SarvamClientOptions) {
    this.apiKey = opts.apiKey;
    this.ttsModel = opts.ttsModel;
    this.outDir = opts.outDir ?? "out";
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.ttsImpl = opts.ttsImpl ?? defaultTtsImpl(opts.apiKey);
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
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
      const cached = JSON.parse(readFileSync(cachePath, "utf8")) as { audioBase64: string; requestId?: string; warnings: string[]; latencyMs?: number };
      const cachedLatency = cached.latencyMs ?? 0;
      this.log({ kind: "tts", requestId: cached.requestId, warnings: cached.warnings, latencyMs: cachedLatency, chars: req.text.length, voice: req.speaker, language: req.language_code, status: 200, cached: true });
      return {
        ok: true,
        status: 200,
        requestId: cached.requestId,
        warnings: cached.warnings ?? [],
        audio: Buffer.from(cached.audioBase64, "base64"),
        codec,
        latencyMs: cachedLatency,
      };
    }

    const fullReq = { ...req, model: this.ttsModel } as TtsRequest;
    let last: TtsOutcome = { ok: false, status: 0, warnings: [], latencyMs: 0, error: "no attempt" };

    for (let attempt = 0; attempt <= 3; attempt++) {
      const started = Date.now();
      const result = await this.ttsImpl(fullReq);
      const latencyMs = Date.now() - started;
      const warnings = result.warnings ?? [];
      const status = result.status ?? 200;

      if (result.audios && result.audios.length > 0) {
        const audio = Buffer.from(result.audios[0], "base64");
        if (audio.length > 0) {
          mkdirSync(join(this.outDir, "cache"), { recursive: true });
          writeFileSync(cachePath, JSON.stringify({ audioBase64: result.audios[0], requestId: result.request_id, warnings, latencyMs }));
          this.log({ kind: "tts", requestId: result.request_id, warnings, latencyMs, chars: req.text.length, voice: req.speaker, language: req.language_code, status, cached: false });
          return { ok: true, status, requestId: result.request_id, warnings, audio, codec, latencyMs };
        }
        last = { ok: false, status, requestId: result.request_id, warnings, latencyMs, error: "empty audio" };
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

  async chat(messages: { role: "system" | "user" | "assistant"; content: string }[]): Promise<string> {
    const res = await this.fetchImpl(`${API_BASE}/v2/chat/completions`, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "sarvam-105b", messages }),
    });
    if (!res.ok) throw new Error(`chat failed: HTTP ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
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
    return json.answers ?? {};
  }
}
