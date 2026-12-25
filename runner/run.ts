import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { computeMetrics, parseWav, toWav } from "./audio";
import { evaluateCase, tagEffectWarnings } from "./oracles";
import { redactRequestIds } from "./scrub";
import { SUITE, SUITE_VERSION } from "./suite";
import { stripTags } from "./text";
import type { SarvamClient } from "./sarvam";
import type {
  AudioMetrics,
  Case,
  CaseResult,
  Dimension,
  Finding,
  HumanVerdict,
  RunResult,
  RunSummary,
  SttOutcome,
  TtsRequest,
  Verdict,
} from "./types";

export type SuiteClient = Pick<SarvamClient, "tts" | "stt">;

export interface RunOptions {
  concurrency?: number;
  outDir?: string;
  suite?: Case[];
  onProgress?: (done: number, total: number, result: CaseResult) => void;
}

const DIMENSIONS: Dimension[] = ["tag-adherence", "tag-mechanics", "languages", "limits", "voices", "settings", "mutations"];

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function processCase(client: SuiteClient, c: Case, runId: string, outDir: string): Promise<CaseResult> {
  try {
    return await processCaseUnsafe(client, c, runId, outDir);
  } catch (e: unknown) {
    const message = redactRequestIds((e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").trim());
    return {
      caseId: c.id,
      title: c.title,
      dimension: c.dimension,
      verdict: "FAIL",
      findings: [{ rule: "runner-error", severity: "FAIL", message }],
      status: 0,
      latencyMs: 0,
      warnings: [],
      chars: stripTags(c.text).length,
      humanVerdict: null,
    };
  }
}

async function processCaseUnsafe(client: SuiteClient, c: Case, runId: string, outDir: string): Promise<CaseResult> {
  const req = {
    text: c.text,
    language_code: c.language_code,
    ...(c.speaker ? { speaker: c.speaker } : {}),
    ...(c.settings ?? {}),
  } as TtsRequest;

  const tts = await client.tts(req);
  const extra: Finding[] = [];
  let audioFile: string | undefined;
  let metrics: AudioMetrics | undefined;
  let wavForStt: Buffer | null = null;
  const codec = tts.codec ?? "wav";

  if (tts.audio && tts.audio.length > 0) {
    const ext = ["linear16", "mulaw", "alaw"].includes(codec) ? "wav" : codec;
    const dir = join(outDir, "audio", runId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${c.id}.${ext}`), tts.audio);
    audioFile = `audio/${runId}/${c.id}.${ext}`;

    if (codec === "wav") {
      try {
        const wav = parseWav(tts.audio);
        metrics = computeMetrics(wav);
        wavForStt = tts.audio;
      } catch (e) {
        extra.push({ rule: "audio-decode", severity: "WARN", message: `could not parse WAV: ${msg(e)}` });
      }
    } else {
      try {
        const wavBuf = await toWav(tts.audio, ext);
        const wav = parseWav(wavBuf);
        metrics = computeMetrics(wav);
        wavForStt = wavBuf;
      } catch (e) {
        extra.push({ rule: "audio-decode", severity: "WARN", message: `could not decode ${codec}: ${msg(e)}` });
      }
    }
  }

  const expectedStatus = c.expect?.status ?? 200;
  let stt: SttOutcome | null = null;
  if (expectedStatus === 200 && wavForStt) {
    if (metrics && metrics.durationSec > 29) {
      extra.push({ rule: "stt-skipped-long", severity: "WARN", message: `audio is ${metrics.durationSec.toFixed(1)}s (> 29s); Saaras REST limit is 30s` });
    } else {
      stt = await client.stt(wavForStt, `${c.id}.wav`);
    }
  }

  const ev = evaluateCase(c, tts, stt, metrics ?? null);
  const findings = [...ev.findings, ...extra];
  const verdict: Verdict = findings.some((f) => f.severity === "FAIL")
    ? "FAIL"
    : findings.some((f) => f.severity === "WARN")
      ? "WARN"
      : ev.verdict;

  return {
    caseId: c.id,
    title: c.title,
    dimension: c.dimension,
    verdict,
    findings,
    status: tts.status,
    latencyMs: tts.latencyMs,
    warnings: tts.warnings,
    requestId: tts.requestId,
    transcript: stt?.transcript,
    detectedLanguage: stt?.languageCode ?? null,
    metrics,
    wer: ev.wer,
    tagLeak: ev.tagLeak,
    audioFile,
    chars: stripTags(c.text).length,
    humanVerdict: null,
  };
}

export async function runSuite(client: SuiteClient, opts: RunOptions = {}): Promise<RunResult> {
  const concurrency = Math.max(1, opts.concurrency ?? 2);
  const outDir = opts.outDir ?? "out";
  const suite = opts.suite ?? SUITE;
  const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(2).toString("hex")}`;
  const startedAt = new Date().toISOString();
  const results: CaseResult[] = new Array(suite.length);
  let next = 0;
  let done = 0;

  const writeRun = (finished: boolean): RunResult => {
    const cases = results.filter(Boolean);
    const run: RunResult = {
      runId,
      startedAt,
      finishedAt: finished ? new Date().toISOString() : "",
      suiteVersion: SUITE_VERSION,
      cases,
      summary: summarize(cases),
    };
    mkdirSync(join(outDir, "runs"), { recursive: true });
    writeFileSync(join(outDir, "runs", `${runId}.json`), JSON.stringify(run, null, 2));
    return run;
  };

  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= suite.length) return;
      const result = await processCase(client, suite[i], runId, outDir);
      results[i] = result;
      done++;
      opts.onProgress?.(done, suite.length, result);
      writeRun(false);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, suite.length) }, () => worker()));

  const cases = results.filter(Boolean);
  for (const { caseId, finding } of tagEffectWarnings(cases)) {
    const target = cases.find((c) => c.caseId === caseId);
    if (target) {
      target.findings.push(finding);
      if (target.verdict === "PASS") target.verdict = "WARN";
    }
  }
  return writeRun(true);
}

export function summarize(cases: CaseResult[]): RunSummary {
  const byDimension = Object.fromEntries(
    DIMENSIONS.map((d) => [d, { total: 0, pass: 0, warn: 0, fail: 0 }]),
  ) as RunSummary["byDimension"];

  let pass = 0;
  let warn = 0;
  let fail = 0;
  for (const c of cases) {
    const d = byDimension[c.dimension];
    if (!d) continue;
    d.total++;
    if (c.verdict === "PASS") {
      pass++;
      d.pass++;
    } else if (c.verdict === "WARN") {
      warn++;
      d.warn++;
    } else {
      fail++;
      d.fail++;
    }
  }

  const lat = cases.map((c) => c.latencyMs).sort((a, b) => a - b);
  const pct = (p: number) => (lat.length ? lat[Math.min(lat.length - 1, Math.max(0, Math.ceil(p * lat.length) - 1))] : 0);
  const worstOffenders = [...cases]
    .filter((c) => c.verdict !== "PASS")
    .sort((a, b) => {
      if (a.verdict !== b.verdict) return a.verdict === "FAIL" ? -1 : 1;
      return b.findings.length - a.findings.length;
    })
    .map((c) => c.caseId);

  return {
    total: cases.length,
    pass,
    warn,
    fail,
    byDimension,
    latency: { p50: pct(0.5), p95: pct(0.95), max: lat.length ? lat[lat.length - 1] : 0 },
    worstOffenders,
  };
}

export function applyHumanVerdict(run: RunResult, caseId: string, verdict: HumanVerdict): RunResult {
  return {
    ...run,
    cases: run.cases.map((c) =>
      c.caseId === caseId ? { ...c, humanVerdict: verdict, reviewedAt: new Date().toISOString() } : c,
    ),
  };
}
