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

export interface DictateOptions {
  languageCode?: string;
  mode?: "transcribe" | "codemix" | "translit" | "verbatim";
  style?: { preset?: string; rules?: string };
  vocabulary?: { word: string; sounds_like?: string[]; description?: string }[];
  context?: { text?: string; reference?: string };
  outputRules?: string;
  timeoutMs?: number;
}

export interface DictateOutcome {
  ok: boolean;
  status?: number;
  transcript?: string;
  text?: string;
  languageCode?: string | null;
  corrections?: { heard: string; wrote: string; source: string }[];
  degraded?: string | null;
  model?: string;
  error?: string;
}

export interface DocAiBlock {
  text: string;
  layoutTag: string;
  readingOrder: number;
  page: number;
}

export interface DocAiOutcome {
  ok: boolean;
  status?: string;
  pages?: number;
  blocks?: DocAiBlock[];
  error?: string;
}

export interface DubExport {
  targetLanguage: string;
  exportType: string;
  status: string;
  downloadUrl?: string;
}

export interface ChatOptions {
  responseFormat?: unknown;
  maxTokens?: number;
  reasoningEffort?: string;
  temperature?: number;
  timeoutMs?: number;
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
      const ext = filename.toLowerCase().split(".").pop() ?? "";
      const mime = ext === "webm" ? "audio/webm" : ext === "ogg" ? "audio/ogg" : ext === "mp3" ? "audio/mpeg" : ext === "m4a" ? "audio/mp4" : "audio/wav";
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), filename);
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
        signal: AbortSignal.timeout(30_000),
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

  /** Dictate: Saaras v4 + Sarvam 105B finishing — returns raw transcript and finished text. */
  async dictate(audio: Buffer, filename = "clip.wav", opts: DictateOptions = {}): Promise<DictateOutcome> {
    try {
      const ext = filename.toLowerCase().split(".").pop() ?? "";
      const mime = ext === "webm" ? "audio/webm" : ext === "ogg" ? "audio/ogg" : ext === "mp3" ? "audio/mpeg" : ext === "m4a" ? "audio/mp4" : "audio/wav";
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), filename);
      if (opts.languageCode) form.append("language_code", opts.languageCode);
      if (opts.mode) form.append("mode", opts.mode);
      if (opts.style) form.append("style", JSON.stringify(opts.style));
      if (opts.vocabulary) form.append("vocabulary", JSON.stringify(opts.vocabulary));
      if (opts.context) form.append("context", JSON.stringify(opts.context));
      if (opts.outputRules) form.append("output_rules", opts.outputRules);
      const res = await this.fetchImpl(`${API_BASE}/v2/dictate`, {
        method: "POST",
        headers: { "api-subscription-key": this.apiKey },
        body: form,
        signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        transcript?: string;
        text?: string;
        language_code?: string | null;
        corrections?: { heard: string; wrote: string; source: string }[];
        degraded?: string | null;
        model?: string;
        error?: { message?: string };
      };
      const out: DictateOutcome = res.ok
        ? {
            ok: true,
            status: res.status,
            transcript: json.transcript ?? "",
            text: json.text ?? "",
            languageCode: json.language_code ?? null,
            corrections: json.corrections ?? [],
            degraded: json.degraded ?? null,
            model: json.model,
          }
        : { ok: false, status: res.status, error: json.error?.message ?? `HTTP ${res.status}` };
      this.log({ kind: "dictate", status: res.status, ok: out.ok });
      return out;
    } catch (e: unknown) {
      const out: DictateOutcome = { ok: false, status: 0, error: e instanceof Error ? e.message : String(e) };
      this.log({ kind: "dictate", status: 0, ok: false, error: out.error });
      return out;
    }
  }

  /** Document AI Parse: submit a PDF, poll until done, return text blocks in reading order. */
  async parseDocument(
    file: Buffer,
    filename: string,
    opts: { language?: string; outputFormat?: "md" | "html" | "json"; pollMs?: number; timeoutMs?: number } = {},
  ): Promise<DocAiOutcome> {
    const pollMs = opts.pollMs ?? 3000;
    const timeoutMs = opts.timeoutMs ?? 180_000;
    try {
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(file)], { type: "application/pdf" }), filename);
      form.append("language", opts.language ?? "en-IN");
      form.append("output_format", opts.outputFormat ?? "md");
      const submit = await this.fetchImpl(`${API_BASE}/doc-ai/v1/job/parse`, {
        method: "POST",
        headers: { "api-subscription-key": this.apiKey },
        body: form,
        signal: AbortSignal.timeout(60_000),
      });
      const job = (await submit.json().catch(() => ({}))) as { job_id?: string; error?: { message?: string } };
      if (!submit.ok || !job.job_id) {
        return { ok: false, error: job.error?.message ?? `parse submit HTTP ${submit.status}` };
      }
      const deadline = Date.now() + timeoutMs;
      let status = "pending";
      while (Date.now() < deadline) {
        await this.sleep(pollMs);
        const st = await this.fetchImpl(`${API_BASE}/doc-ai/v1/job/${job.job_id}/status`, {
          headers: { "api-subscription-key": this.apiKey },
          signal: AbortSignal.timeout(30_000),
        });
        const sj = (await st.json().catch(() => ({}))) as { status?: string };
        status = sj.status ?? status;
        if (["completed", "partially_completed", "failed", "rejected"].includes(status)) break;
      }
      if (!["completed", "partially_completed"].includes(status)) {
        return { ok: false, status, error: `parse job ${status}` };
      }
      const res = await this.fetchImpl(`${API_BASE}/doc-ai/v1/job/${job.job_id}/results`, {
        headers: { "api-subscription-key": this.apiKey },
        signal: AbortSignal.timeout(60_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        documents?: { page_count?: number; pages?: { page_num: number; blocks?: { text: string; layout_tag: string; reading_order: number }[] }[] }[];
        error?: { message?: string };
      };
      if (!res.ok) return { ok: false, status, error: json.error?.message ?? `parse results HTTP ${res.status}` };
      const blocks: DocAiBlock[] = [];
      let pages = 0;
      for (const doc of json.documents ?? []) {
        pages += doc.page_count ?? doc.pages?.length ?? 0;
        for (const page of doc.pages ?? []) {
          for (const b of page.blocks ?? []) {
            blocks.push({ text: b.text, layoutTag: b.layout_tag, readingOrder: b.reading_order, page: page.page_num });
          }
        }
      }
      blocks.sort((a, b) => a.page - b.page || a.readingOrder - b.readingOrder);
      this.log({ kind: "docai", status: 200, ok: true, pages, blocks: blocks.length });
      return { ok: true, status, pages, blocks };
    } catch (e: unknown) {
      const out: DocAiOutcome = { ok: false, error: e instanceof Error ? e.message : String(e) };
      this.log({ kind: "docai", status: 0, ok: false, error: out.error });
      return out;
    }
  }

  /** Token Factory chat completion with an explicit model and optional structured output. */
  async chatWith(
    model: string,
    messages: { role: "system" | "user" | "assistant"; content: string }[],
    opts: ChatOptions = {},
  ): Promise<string> {
    const body: Record<string, unknown> = { model, messages };
    if (opts.responseFormat) body.response_format = opts.responseFormat;
    if (opts.maxTokens) body.max_tokens = opts.maxTokens;
    if (opts.reasoningEffort) body.reasoning_effort = opts.reasoningEffort;
    if (opts.temperature !== undefined) body.temperature = opts.temperature;
    const res = await this.fetchImpl(`${API_BASE}/v2/chat/completions`, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
    });
    if (!res.ok) throw new Error(`chat failed: HTTP ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    this.log({ kind: "chat", model, status: res.status, ok: true });
    return json.choices?.[0]?.message?.content ?? "";
  }

  async chat(messages: { role: "system" | "user" | "assistant"; content: string }[]): Promise<string> {
    return this.chatWith("sarvam-105b", messages);
  }

  async prism(state: string, questions: Record<string, unknown>): Promise<Record<string, { type: string; [k: string]: unknown }>> {
    const res = await this.fetchImpl(`${API_BASE}/v2/systemone`, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "sarvam-prism", state, questions }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`prism failed: HTTP ${res.status}`);
    const json = (await res.json()) as { answers?: Record<string, { type: string; [k: string]: unknown }> };
    this.log({ kind: "prism", status: res.status, ok: true });
    return json.answers ?? {};
  }

  // ---- Content Studio dubbing (create -> upload -> start -> poll -> exports) ----

  async createDub(opts: {
    srcLang: string;
    targetLangs: string[];
    exportOptions?: string[];
    voiceCloning?: boolean;
    numSpeakers?: number;
    register?: string;
    jobName?: string;
  }): Promise<{ ok: boolean; jobId?: string; uploadUrl?: string; error?: string }> {
    try {
      const res = await this.fetchImpl(`${API_BASE}/dubbing/jobs`, {
        method: "POST",
        headers: { "api-subscription-key": this.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          src_lang: opts.srcLang,
          target_langs: opts.targetLangs,
          export_options: opts.exportOptions ?? ["audio", "srt"],
          voice_cloning: opts.voiceCloning ?? true,
          num_speakers: opts.numSpeakers ?? 1,
          register: opts.register ?? "modern-colloquial",
          job_name: opts.jobName,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { job_id?: string; upload_url?: string };
        message?: string;
        error?: { message?: string };
      };
      const out = res.ok && json.data?.job_id
        ? { ok: true, jobId: json.data.job_id, uploadUrl: json.data.upload_url }
        : { ok: false, error: json.error?.message ?? json.message ?? `create dub HTTP ${res.status}` };
      this.log({ kind: "dub-create", status: res.status, ok: out.ok });
      return out;
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async uploadDub(uploadUrl: string, media: Buffer, contentType: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.fetchImpl(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType, "x-ms-blob-type": "BlockBlob" },
        body: new Uint8Array(media),
        signal: AbortSignal.timeout(120_000),
      });
      this.log({ kind: "dub-upload", status: res.status, ok: res.ok });
      return res.ok ? { ok: true } : { ok: false, error: `upload HTTP ${res.status}` };
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async startDub(jobId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.fetchImpl(`${API_BASE}/dubbing/jobs/${jobId}/start`, {
        method: "POST",
        headers: { "api-subscription-key": this.apiKey },
        signal: AbortSignal.timeout(30_000),
      });
      this.log({ kind: "dub-start", status: res.status, ok: res.ok });
      return res.ok ? { ok: true } : { ok: false, error: `start dub HTTP ${res.status}` };
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async getDubStatus(jobId: string): Promise<{ ok: boolean; status?: string; progress?: number; step?: string; error?: string }> {
    try {
      const res = await this.fetchImpl(`${API_BASE}/dubbing/jobs/${jobId}/live-status`, {
        headers: { "api-subscription-key": this.apiKey },
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { status?: string; progress?: number; current_step_label?: string; error_message?: string | null };
      };
      if (!res.ok || !json.data) return { ok: false, error: `live-status HTTP ${res.status}` };
      return { ok: true, status: json.data.status, progress: json.data.progress, step: json.data.current_step_label ?? undefined, error: json.data.error_message ?? undefined };
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async getDubExports(jobId: string, limit = 100): Promise<{ ok: boolean; exports?: DubExport[]; error?: string }> {
    try {
      const res = await this.fetchImpl(`${API_BASE}/dubbing/jobs/${jobId}/export-status?limit=${limit}`, {
        headers: { "api-subscription-key": this.apiKey },
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { exports?: { target_language: string; export_type: string; status: string; download_url?: string }[] };
      };
      if (!res.ok) return { ok: false, error: `export-status HTTP ${res.status}` };
      return {
        ok: true,
        exports: (json.data?.exports ?? []).map((e) => ({
          targetLanguage: e.target_language,
          exportType: e.export_type,
          status: e.status,
          downloadUrl: e.download_url,
        })),
      };
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async downloadDub(url: string): Promise<Buffer | null> {
    try {
      const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }
}
