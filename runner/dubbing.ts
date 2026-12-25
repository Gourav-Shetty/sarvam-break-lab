import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DubExport, SarvamClient } from "./sarvam";

export interface DubLanguageResult {
  language_code: string;
  language: string;
  audioFile?: string;
  srtFile?: string;
  srt?: string;
  status: string;
  error?: string;
}

export interface DubbingResult {
  source: { file: string; durationSec: number; transcript?: string };
  languages: DubLanguageResult[];
  elapsedMs: number;
  ok: boolean;
  error?: string;
}

export const DUB_LANGUAGES: Record<string, string> = {
  "hi-IN": "Hindi",
  "ta-IN": "Tamil",
  "te-IN": "Telugu",
  "bn-IN": "Bengali",
  "gu-IN": "Gujarati",
  "kn-IN": "Kannada",
  "ml-IN": "Malayalam",
  "mr-IN": "Marathi",
  "pa-IN": "Punjabi",
  "or-IN": "Odia",
};

const TERMINAL = new Set(["completed", "partial_failure", "failed", "deleted"]);

function mimeFor(path: string): string {
  const ext = path.toLowerCase().split(".").pop() ?? "";
  if (ext === "wav") return "audio/wav";
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "m4a") return "audio/mp4";
  if (ext === "mp4") return "video/mp4";
  return "application/octet-stream";
}

/**
 * Content Studio dubbing: create one job for every target language, upload the
 * media, start it, poll live-status and export-status, and save audio + SRT.
 */
export async function runDubbing(
  client: Pick<SarvamClient, "createDub" | "uploadDub" | "startDub" | "getDubStatus" | "getDubExports" | "downloadDub">,
  opts: {
    media: Buffer;
    mediaPath: string;
    srcLang: string;
    targetLangs: string[];
    outDir: string;
    exportOptions?: ("audio" | "srt" | "video")[];
    jobName?: string;
    pollMs?: number;
    timeoutMs?: number;
    onProgress?: (msg: string) => void;
  },
): Promise<DubbingResult> {
  const started = Date.now();
  const pollMs = opts.pollMs ?? 10_000;
  const timeoutMs = opts.timeoutMs ?? 15 * 60_000;
  const exportOptions = opts.exportOptions ?? ["audio", "srt"];
  const progress = opts.onProgress ?? (() => {});
  const base: DubbingResult = {
    source: { file: opts.mediaPath.replace(/\\/g, "/"), durationSec: 0 },
    languages: opts.targetLangs.map((code) => ({ language_code: code, language: DUB_LANGUAGES[code] ?? code, status: "pending" })),
    elapsedMs: 0,
    ok: false,
  };

  const created = await client.createDub({
    srcLang: opts.srcLang,
    targetLangs: opts.targetLangs,
    exportOptions,
    voiceCloning: true,
    numSpeakers: 1,
    register: "modern-colloquial",
    jobName: opts.jobName ?? opts.mediaPath.split(/[\\/]/).pop(),
  });
  if (!created.ok || !created.jobId || !created.uploadUrl) {
    return { ...base, error: created.error ?? "create dub failed", elapsedMs: Date.now() - started };
  }
  progress(`job ${created.jobId} created`);

  const uploaded = await client.uploadDub(created.uploadUrl, opts.media, mimeFor(opts.mediaPath));
  if (!uploaded.ok) return { ...base, error: uploaded.error ?? "upload failed", elapsedMs: Date.now() - started };
  const startedJob = await client.startDub(created.jobId);
  if (!startedJob.ok) return { ...base, error: startedJob.error ?? "start failed", elapsedMs: Date.now() - started };
  progress("uploaded and started");

  const deadline = Date.now() + timeoutMs;
  let lastStatus = "queued";
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollMs));
    const st = await client.getDubStatus(created.jobId);
    if (!st.ok) continue;
    lastStatus = st.status ?? lastStatus;
    progress(`${st.progress ?? 0}% ${st.step ?? lastStatus}`);
    if (TERMINAL.has(lastStatus)) break;
  }
  if (lastStatus === "failed" || lastStatus === "deleted") {
    return { ...base, error: `dubbing job ${lastStatus}`, elapsedMs: Date.now() - started };
  }
  if (!TERMINAL.has(lastStatus)) {
    return { ...base, error: `dubbing timed out at ${lastStatus}`, elapsedMs: Date.now() - started };
  }

  // Wait for every (language, format) export to settle.
  const wanted = new Set<string>();
  for (const lang of opts.targetLangs) for (const fmt of exportOptions) wanted.add(`${lang}|${fmt}`);
  let exports: DubExport[] = [];
  while (Date.now() < deadline) {
    const ex = await client.getDubExports(created.jobId, 100);
    if (ex.ok && ex.exports) {
      exports = ex.exports;
      const settled = new Set(
        exports.filter((e) => e.status === "completed" || e.status === "failed").map((e) => `${e.targetLanguage}|${e.exportType}`),
      );
      if ([...wanted].every((w) => settled.has(w))) break;
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }

  mkdirSync(opts.outDir, { recursive: true });
  const languages: DubLanguageResult[] = [];
  for (const code of opts.targetLangs) {
    const item: DubLanguageResult = { language_code: code, language: DUB_LANGUAGES[code] ?? code, status: "failed" };
    for (const fmt of exportOptions) {
      const e = exports.find((x) => x.targetLanguage === code && x.exportType === fmt && x.status === "completed" && x.downloadUrl);
      if (!e?.downloadUrl) continue;
      const data = await client.downloadDub(e.downloadUrl);
      if (!data) continue;
      if (fmt === "srt") {
        const srtFile = join(opts.outDir, `${code}.srt`);
        writeFileSync(srtFile, data);
        item.srtFile = srtFile.replace(/\\/g, "/");
        item.srt = data.toString("utf8");
      } else {
        const ext = fmt === "video" ? "mp4" : "wav";
        const audioFile = join(opts.outDir, `${code}.${ext}`);
        writeFileSync(audioFile, data);
        item.audioFile = audioFile.replace(/\\/g, "/");
      }
    }
    item.status = item.audioFile ? "completed" : "failed";
    if (!item.audioFile) item.error = "no audio export";
    languages.push(item);
  }

  return {
    source: base.source,
    languages,
    elapsedMs: Date.now() - started,
    ok: languages.some((l) => l.status === "completed"),
  };
}
