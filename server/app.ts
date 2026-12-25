import express from "express";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { applyHumanVerdict, runSuite } from "../runner/run";
import { buildFeedbackReport } from "../runner/report";
import { describeChange } from "../runner/dictate";
import { loadAllRules, shield } from "../runner/shield";
import type { ImmunizedItem } from "../runner/chaos";
import type { HumanVerdict, RunResult } from "../runner/types";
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

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  const runs = new Map<string, RunEntry>();
  const impl = deps.runSuiteImpl ?? runSuite;
  const health = deps.health ?? {
    keyConfigured: Boolean(process.env.SARVAM_API_KEY),
    modelConfigured: Boolean(process.env.TTS_MODEL),
  };

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, keyConfigured: health.keyConfigured, modelConfigured: health.modelConfigured });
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
