import express from "express";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { applyHumanVerdict, runSuite } from "../runner/run";
import { buildFeedbackReport } from "../runner/report";
import { describeChange } from "../runner/dictate";
import { loadAllRules, shield } from "../runner/shield";
import { ProxyMetrics } from "./metrics";
import { VOICE_LANG, type ImmunizedItem } from "../runner/chaos";
import type { HumanVerdict, RunResult, TtsRequest } from "../runner/types";
import type { SarvamClient } from "../runner/sarvam";

export interface AppDeps {
  client: SarvamClient;
  outDir: string;
  distDir?: string;
  health?: { keyConfigured: boolean; modelConfigured: boolean };
  runSuiteImpl?: typeof runSuite;
  showcaseImpl?: () => Promise<unknown>;
  immunizeImpl?: (caseId: string) => Promise<ImmunizedItem>;
}

interface RunEntry {
  status: "running" | "done" | "error";
  done: number;
  total: number;
  run?: RunResult;
  error?: string;
}

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

const PROXY_VOICE_MAP: Record<string, string> = {
  alloy: "aparna_en_companion",
  amber: "varun_en_ads",
  ash: "dev_en_conversational",
  coral: "chandrika_en_stories",
  echo: "rustom_en_suspense",
  fable: "neha_en_latenight",
  nova: "ishita_enhi_companion",
  onyx: "mukul_hi_suspense",
  sage: "roopa_hi_companion",
  shimmer: "nupur_en_kids",
};

const PROXY_FORMAT_MAP: Record<string, { codec: "mp3" | "opus" | "linear16" | "wav"; contentType: string; sampleRate?: 24000 }> = {
  mp3: { codec: "mp3", contentType: "audio/mpeg" },
  opus: { codec: "opus", contentType: "audio/ogg; codecs=opus", sampleRate: 24000 },
  pcm: { codec: "linear16", contentType: "audio/pcm" },
  wav: { codec: "wav", contentType: "audio/wav" },
};

const PROXY_MODEL_ALIASES: Record<string, () => string | undefined> = {
  "sarvam-tts": () => process.env.TTS_MODEL,
};

function concatProxyAudio(buffers: Buffer[], fmtKey: string): Buffer {
  if (buffers.length === 1) return buffers[0];
  if (fmtKey === "pcm") return Buffer.concat(buffers);
  const dir = mkdtempSync(join(tmpdir(), "cv-proxy-"));
  try {
    const inputs: string[] = [];
    const parts: string[] = [];
    buffers.forEach((buf, i) => {
      const file = join(dir, `chunk-${i}.${fmtKey}`);
      writeFileSync(file, buf);
      inputs.push("-i", file);
      parts.push(`[${i}:a]`);
    });
    const outFile = join(dir, `out.${fmtKey}`);
    const codecArgs =
      fmtKey === "mp3"
        ? ["-c:a", "libmp3lame", "-q:a", "4"]
        : fmtKey === "opus"
          ? ["-c:a", "libopus"]
          : ["-c:a", "pcm_s16le"];
    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      ...inputs,
      "-filter_complex", `${parts.join("")}concat=n=${buffers.length}:v=0:a=1[out]`,
      "-map", "[out]", ...codecArgs, outFile,
    ]);
    return readFileSync(outFile);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  const runs = new Map<string, RunEntry>();
  const proxyMetrics = new ProxyMetrics();
  const impl = deps.runSuiteImpl ?? runSuite;
  const health = deps.health ?? {
    keyConfigured: Boolean(process.env.SARVAM_API_KEY),
    modelConfigured: Boolean(process.env.TTS_MODEL),
  };

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, keyConfigured: health.keyConfigured, modelConfigured: health.modelConfigured });
  });

  // Local-only telemetry for the /v1/audio/speech proxy (no prompt text, no keys, no model IDs).
  app.get("/api/metrics", (_req, res) => {
    res.json(proxyMetrics.summary());
  });

  app.post("/api/runs", (_req, res) => {
    const id = `run-${Date.now().toString(36)}-${randomBytes(2).toString("hex")}`;
    const entry: RunEntry = { status: "running", done: 0, total: 0 };
    runs.set(id, entry);
    Promise.resolve()
      .then(() =>
        impl(deps.client, {
          outDir: deps.outDir,
          onProgress: (done, total) => {
            entry.done = done;
            entry.total = total;
          },
        }),
      )
      .then((run) => {
        entry.status = "done";
        entry.run = run;
        entry.done = run.cases.length;
        entry.total = run.cases.length;
      })
      .catch((e: unknown) => {
        entry.status = "error";
        entry.error = e instanceof Error ? e.message : String(e);
      });
    res.status(202).json({ runId: id });
  });

  app.get("/api/runs/:id", (req, res) => {
    const entry = runs.get(req.params.id);
    if (!entry) return res.status(404).json({ error: "run not found" });
    res.json({ status: entry.status, done: entry.done, total: entry.total, run: entry.run, error: entry.error });
  });

  app.get("/api/audio/immunized/:file", (req, res) => {
    const { file } = req.params;
    if (!SAFE_NAME.test(file) || file.includes("..")) return res.status(400).json({ error: "invalid path" });
    const base = resolve(deps.outDir, "chaos", "immunized");
    const full = resolve(base, file);
    if (!full.startsWith(base + sep) || !existsSync(full)) return res.status(404).json({ error: "audio not found" });
    res.sendFile(full);
  });

  app.get("/api/chaos-audio/:runId/:file", (req, res) => {
    const { runId, file } = req.params;
    if (!SAFE_NAME.test(runId) || !SAFE_NAME.test(file) || runId.includes("..") || file.includes("..")) {
      return res.status(400).json({ error: "invalid path" });
    }
    const base = resolve(deps.outDir, "chaos", "audio");
    const full = resolve(base, runId, file);
    if (!full.startsWith(base + sep) || !existsSync(full)) return res.status(404).json({ error: "audio not found" });
    res.sendFile(full);
  });

  app.get("/api/audio/:runId/:file", (req, res) => {
    const { runId, file } = req.params;
    if (!SAFE_NAME.test(runId) || !SAFE_NAME.test(file) || runId.includes("..") || file.includes("..")) {
      return res.status(400).json({ error: "invalid path" });
    }
    const base = resolve(deps.outDir, "audio");
    const full = resolve(base, runId, file);
    if (!full.startsWith(base + sep) || !existsSync(full)) return res.status(404).json({ error: "audio not found" });
    res.sendFile(full);
  });

  app.post("/api/runs/:id/review", (req, res) => {
    const entry = runs.get(req.params.id);
    if (!entry || !entry.run) return res.status(404).json({ error: "run not found or not finished" });
    const { caseId, verdict } = req.body as { caseId?: string; verdict?: HumanVerdict };
    if (!caseId || !["confirmed", "rejected", null].includes(verdict ?? null)) {
      return res.status(400).json({ error: "caseId and verdict (confirmed|rejected|null) are required" });
    }
    const next = applyHumanVerdict(entry.run, caseId, verdict ?? null);
    entry.run = next;
    mkdirSync(join(deps.outDir, "runs"), { recursive: true });
    writeFileSync(join(deps.outDir, "runs", `${next.runId}.json`), JSON.stringify(next, null, 2));
    res.json({ case: next.cases.find((c) => c.caseId === caseId) });
  });

  app.post("/api/shield", (req, res) => {
    const { text } = req.body as { text?: unknown };
    if (typeof text !== "string") return res.status(400).json({ error: "text is required" });
    if (text.length > 5000) return res.status(400).json({ error: "text is longer than 5000 chars" });
    res.json(shield(text, loadAllRules()));
  });

  // Local Lab mic recorder: raw audio body -> Saaras transcript + Dictate finished text.
  app.post("/api/dictate", express.raw({ type: () => true, limit: "12mb" }), async (req, res) => {
    const audio = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (audio.length === 0) return res.status(400).json({ error: "audio body is required" });
    if (audio.length > 10_000_000) return res.status(413).json({ error: "audio is larger than 10 MB" });
    const contentType = String(req.headers["content-type"] ?? "");
    const ext = contentType.includes("wav") ? "wav" : contentType.includes("ogg") ? "ogg" : contentType.includes("mp4") || contentType.includes("m4a") ? "m4a" : "webm";
    const languageCode = typeof req.query.language_code === "string" && req.query.language_code ? req.query.language_code : undefined;
    const modeRaw = typeof req.query.mode === "string" ? req.query.mode : undefined;
    const mode = modeRaw && ["transcribe", "codemix", "translit", "verbatim"].includes(modeRaw) ? (modeRaw as "transcribe" | "codemix" | "translit" | "verbatim") : undefined;
    try {
      const [stt, dict] = await Promise.all([
        deps.client.stt(audio, `mic.${ext}`),
        deps.client.dictate(audio, `mic.${ext}`, { languageCode, mode }),
      ]);
      if (!dict.ok) return res.status(502).json({ error: dict.error ?? "dictate failed", saaras: stt.transcript ?? null });
      const saaras = stt.transcript ?? "";
      const dictateText = dict.text ?? "";
      res.json({
        saaras,
        dictateTranscript: dict.transcript ?? "",
        dictateText,
        languageCode: dict.languageCode ?? null,
        corrections: dict.corrections ?? [],
        degraded: dict.degraded ?? null,
        changed: Boolean(saaras && dictateText && saaras.trim() !== dictateText.trim()),
        change: describeChange(saaras, dictateText),
      });
    } catch (e: unknown) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  app.post("/api/immunize", async (req, res) => {
    if (!deps.immunizeImpl) return res.status(501).json({ error: "immunize not configured" });
    const { caseId } = req.body as { caseId?: unknown };
    if (typeof caseId !== "string" || !caseId) return res.status(400).json({ error: "caseId is required" });
    try {
      res.json(await deps.immunizeImpl(caseId));
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      res.status(message.startsWith("node not found") ? 404 : 500).json({ error: message });
    }
  });

  app.post("/api/showcase", async (_req, res) => {
    if (!deps.showcaseImpl) return res.status(501).json({ error: "showcase not configured" });
    try {
      res.json(await deps.showcaseImpl());
    } catch (e: unknown) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  // OpenAI-compatible drop-in TTS proxy (local server only; never exposes internal model IDs).
  app.post("/v1/audio/speech", async (req, res) => {
    const body = (req.body ?? {}) as {
      model?: unknown;
      input?: unknown;
      voice?: unknown;
      response_format?: unknown;
    };
    if (typeof body.input !== "string" || body.input.trim().length === 0) {
      return res.status(400).json({ error: { message: "input is required", type: "invalid_request_error" } });
    }
    const alias = typeof body.model === "string" && body.model.trim() ? body.model.trim() : "sarvam-tts";
    const resolveModel = PROXY_MODEL_ALIASES[alias];
    if (!resolveModel) {
      return res.status(400).json({ error: { message: `unsupported model alias: ${alias}`, type: "invalid_request_error" } });
    }
    // Resolve via env without leaking the real model ID in headers or errors.
    void resolveModel();

    const voiceRaw = typeof body.voice === "string" && body.voice.trim() ? body.voice.trim() : "alloy";
    const primarySpeaker = PROXY_VOICE_MAP[voiceRaw] ?? (VOICE_LANG[voiceRaw] ? voiceRaw : "aparna_en_companion");
    const primaryLang = VOICE_LANG[primarySpeaker] ?? "en-IN";
    const fallbackSpeaker = primarySpeaker === "aparna_en_companion" ? "dev_en_conversational" : "aparna_en_companion";
    const fallbackLang = VOICE_LANG[fallbackSpeaker] ?? "en-IN";

    const fmtKey = typeof body.response_format === "string" && body.response_format.trim() ? body.response_format.trim().toLowerCase() : "mp3";
    const fmt = PROXY_FORMAT_MAP[fmtKey];
    if (!fmt) {
      return res.status(400).json({ error: { message: `unsupported response_format: ${fmtKey}`, type: "invalid_request_error" } });
    }

    const shielded = shield(body.input, loadAllRules());
    const chunks = shielded.chunks.length > 0 ? shielded.chunks : [shielded.text || body.input];

    const buildReq = (text: string, speaker: string, language_code: string): TtsRequest =>
      ({
        text,
        language_code,
        speaker,
        output_audio_codec: fmt.codec,
        ...(fmt.sampleRate ? { speech_sample_rate: fmt.sampleRate } : {}),
      }) as TtsRequest;

    try {
      const chunkBuffers: Buffer[] = [];
      let fallbacks = 0;
      for (const chunk of chunks) {
        let attempt = await deps.client.tts(buildReq(chunk, primarySpeaker, primaryLang));
        if (!attempt.ok || !attempt.audio) {
          fallbacks += 1;
          attempt = await deps.client.tts(buildReq(chunk, fallbackSpeaker, fallbackLang));
        }
        if (!attempt.ok || !attempt.audio) {
          res.setHeader("x-litellm-attempted-fallbacks", String(fallbacks));
          res.setHeader("x-litellm-model-id", alias);
          res.setHeader("x-chaosvoice-rules-applied", String(shielded.applied.length));
          res.setHeader("x-chaosvoice-shield-ms", shielded.elapsedMs.toFixed(2));
          res.setHeader("x-chaosvoice-chunks", String(chunks.length));
          proxyMetrics.record({ status: 502, rulesApplied: shielded.applied.length, shieldMs: shielded.elapsedMs, chunks: chunks.length, fallbacks });
          return res.status(502).json({ error: { message: attempt.error ?? "TTS proxy failed", type: "api_error" } });
        }
        chunkBuffers.push(attempt.audio);
      }
      const audio = concatProxyAudio(chunkBuffers, fmtKey);
      res.setHeader("Content-Type", fmt.contentType);
      res.setHeader("x-litellm-attempted-fallbacks", String(fallbacks));
      res.setHeader("x-litellm-model-id", alias);
      res.setHeader("x-chaosvoice-rules-applied", String(shielded.applied.length));
      res.setHeader("x-chaosvoice-shield-ms", shielded.elapsedMs.toFixed(2));
      res.setHeader("x-chaosvoice-chunks", String(chunks.length));
      proxyMetrics.record({ status: 200, rulesApplied: shielded.applied.length, shieldMs: shielded.elapsedMs, chunks: chunks.length, fallbacks });
      return res.status(200).send(audio);
    } catch (e: unknown) {
      res.setHeader("x-litellm-model-id", alias);
      proxyMetrics.record({ status: 500, rulesApplied: shielded.applied.length, shieldMs: shielded.elapsedMs, chunks: chunks.length, fallbacks: 0 });
      return res.status(500).json({ error: { message: e instanceof Error ? e.message : String(e), type: "api_error" } });
    }
  });

  app.post("/api/export/report", (_req, res) => {
    const done = [...runs.values()].filter((e) => e.status === "done" && e.run).map((e) => e.run!) as RunResult[];
    if (done.length === 0) return res.status(404).json({ error: "no finished run to report on" });
    const run = done[done.length - 1];
    const { markdown, json } = buildFeedbackReport(run, {
      name: process.env.REPORT_NAME,
      email: process.env.REPORT_EMAIL,
      team: process.env.REPORT_TEAM,
      project: process.env.REPORT_PROJECT ?? "ChaosVoice",
      repoUrl: process.env.REPORT_REPO,
    });
    mkdirSync(deps.outDir, { recursive: true });
    const markdownPath = join(deps.outDir, "feedback-report.md");
    const jsonPath = join(deps.outDir, "feedback-report.json");
    writeFileSync(markdownPath, markdown);
    writeFileSync(jsonPath, JSON.stringify(json, null, 2));
    res.json({ markdownPath, jsonPath });
  });

  const dist = deps.distDir ?? join("web", "dist");
  if (existsSync(dist)) {
    app.use("/sarvam-break-lab", express.static(dist));
    app.get("/", (_req, res) => res.redirect(302, "/sarvam-break-lab/"));
    app.get(/^\/sarvam-break-lab(\/.*)?$/, (_req, res) => res.sendFile(resolve(dist, "index.html")));
  }

  return app;
}
