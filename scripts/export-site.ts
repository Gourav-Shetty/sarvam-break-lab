import "dotenv/config";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { computePeaks, parseWav } from "../runner/audio";
import { assertPublicSafe, redactRequestIds, scrubRun, type Secrets } from "../runner/scrub";
import type { CaseResult, RunResult } from "../runner/types";
import type { ShowcaseResult } from "../runner/showcase";
import type { ChaosRun, ImmunizedItem } from "../runner/chaos";
import type { VoiceAgentRun } from "../runner/voice-agent";
import type { CoworkRun } from "../runner/cowork";

const modelId = process.env.TTS_MODEL?.trim() ?? "";
const previewHost = process.env.PREVIEW_HOST?.trim() ?? "";
const apiKey = process.env.SARVAM_API_KEY?.trim();
if (!modelId) {
  console.error("TTS_MODEL is not set in .env — refusing to export without a secret scan.");
  process.exit(1);
}
const voiceAgentsApiKey = process.env.VOICE_AGENTS_API_KEY?.trim();
const secrets: Secrets = { modelId, previewHost, apiKey, voiceAgentsApiKey };

const publicAudioDir = join("web", "public", "audio");
const publicDataDir = join("web", "public", "data");
mkdirSync(publicAudioDir, { recursive: true });
mkdirSync(publicDataDir, { recursive: true });

function toMp3(src: string, dest: string): boolean {
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", src, "-ac", "1", "-b:a", "64k", dest]);
    return true;
  } catch {
    return false;
  }
}

function peaksOf(src: string): number[] {
  try {
    return computePeaks(parseWav(readFileSync(src)), 60);
  } catch {
    return [];
  }
}

function scrubCase(c: CaseResult): CaseResult {
  const { requestId: _requestId, ...rest } = c;
  return { ...rest, findings: rest.findings.map((f) => ({ ...f, message: redactRequestIds(f.message) })) };
}

// ---- Break Board (skip when out/runs is missing, e.g. on a fresh CI runner) ----
const runsDir = "out/runs";
if (existsSync(runsDir)) {
  const runs = readdirSync(runsDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ f, m: statSync(join(runsDir, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  if (runs.length > 0) {
    const rawRun = JSON.parse(readFileSync(join(runsDir, runs[0].f), "utf8")) as RunResult;
    const run = scrubRun(rawRun);
    let converted = 0;
    for (const c of run.cases) {
      if (!c.audioFile) continue;
      const src = join("out", c.audioFile);
      if (!existsSync(src)) {
        delete c.audioFile;
        continue;
      }
      const dest = join(publicAudioDir, `${c.caseId}.mp3`);
      if (toMp3(src, dest)) {
        c.audioFile = `audio/${c.caseId}.mp3`;
        converted++;
      } else {
        delete c.audioFile;
      }
    }
    assertPublicSafe(run, secrets);
    writeFileSync(join(publicDataDir, "break-board.json"), JSON.stringify(run, null, 2));
    console.log(`exported Break Board run ${run.runId}: ${run.cases.length} cases, ${converted} clips`);
  }
} else {
  console.log("no out/runs — keeping the committed break-board.json");
}

// ---- Showcase ----
const showcasePath = join("out", "showcase", "showcase.json");
const showcaseMp3 = join("out", "showcase", "last-train-home.mp3");
if (existsSync(showcasePath) && existsSync(showcaseMp3)) {
  const s = JSON.parse(readFileSync(showcasePath, "utf8")) as ShowcaseResult;
  copyFileSync(showcaseMp3, join(publicAudioDir, "showcase.mp3"));
  const showcaseOut = {
    title: s.title,
    audioFile: "audio/showcase.mp3",
    durationSec: s.durationSec,
    captions: s.captions,
    lines: s.lines.map((l) => ({
      line: l.line,
      takes: l.takes.map((t) => ({ take: t.take, warnings: t.warnings, verdict: t.verdict })),
      chosenTake: l.chosenTake,
      reason: l.reason,
    })),
  };
  assertPublicSafe(showcaseOut, secrets);
  writeFileSync(join(publicDataDir, "showcase.json"), JSON.stringify(showcaseOut, null, 2));
  console.log("exported Showcase (redacted)");
}

// ---- ChaosVoice: attack tree + immunized before/after ----
const chaosPath = join("out", "chaos", "latest.json");
const immunizedPath = join("out", "chaos", "immunized.json");
const chaosAudioDir = join(publicAudioDir, "chaos");
mkdirSync(chaosAudioDir, { recursive: true });

if (existsSync(chaosPath)) {
  // Prune stale chaos clips from previous runs so the committed set matches the current run.
  for (const f of readdirSync(chaosAudioDir)) {
    if (f.endsWith(".mp3")) rmSync(join(chaosAudioDir, f), { force: true });
  }
  const run = JSON.parse(readFileSync(chaosPath, "utf8")) as ChaosRun;
  let clips = 0;
  const nodes = run.nodes.map((n) => {
    const src = join("out", "chaos", n.result.audioFile ?? "");
    let audioFile: string | undefined;
    let peaks: number[] = [];
    if (n.result.audioFile && existsSync(src)) {
      const dest = join(chaosAudioDir, `${n.id}.mp3`);
      if (toMp3(src, dest)) {
        audioFile = `audio/chaos/${n.id}.mp3`;
        peaks = peaksOf(src);
        clips++;
      }
    }
    const result = scrubCase({ ...n.result, audioFile });
    return { id: n.id, parentId: n.parentId, generation: n.generation, text: n.text, language_code: n.language_code, speaker: n.speaker, trap: n.trap, score: n.score, peaks, result, triage: n.triage };
  });

  const items: unknown[] = [];
  if (existsSync(immunizedPath)) {
    const imm = JSON.parse(readFileSync(immunizedPath, "utf8")) as { items: ImmunizedItem[] };
    for (const it of imm.items) {
      const beforeSrc = join("out", "chaos", it.before.result.audioFile ?? "");
      const afterSrc = join("out", it.after.audioFile ?? "");
      const beforeDest = join(chaosAudioDir, `immunized-${it.nodeId}-before.mp3`);
      const afterDest = join(chaosAudioDir, `immunized-${it.nodeId}-after.mp3`);
      const beforeOk = existsSync(beforeSrc) && toMp3(beforeSrc, beforeDest);
      const afterOk = existsSync(afterSrc) && toMp3(afterSrc, afterDest);
      items.push({
        nodeId: it.nodeId,
        rule: it.rule,
        coveredBy: it.coveredBy,
        shielded: it.shielded,
        chunks: it.chunks,
        applied: it.applied,
        elapsedMs: it.elapsedMs,
        before: {
          score: it.before.score,
          result: scrubCase({ ...it.before.result, audioFile: beforeOk ? `audio/chaos/immunized-${it.nodeId}-before.mp3` : undefined }),
          peaks: beforeOk ? peaksOf(beforeSrc) : [],
        },
        after: {
          score: it.after.score,
          result: scrubCase({ ...it.after.result, audioFile: afterOk ? `audio/chaos/immunized-${it.nodeId}-after.mp3` : undefined }),
          peaks: afterOk ? peaksOf(afterSrc) : [],
        },
      });
    }
  }

  const chaosOut = { runId: run.runId, startedAt: run.startedAt, finishedAt: run.finishedAt, summary: run.summary, nodes, immunized: items };
  assertPublicSafe(chaosOut, secrets);
  writeFileSync(join(publicDataDir, "chaos.json"), JSON.stringify(chaosOut, null, 2));
  console.log(`exported ChaosVoice: ${nodes.length} nodes, ${clips} clips, ${items.length} immunized`);
} else {
  console.log("no out/chaos/latest.json — skipping chaos export");
}

// ---- Multilingual expansion (Mayura -> shield -> TTS -> Saaras, 10 Indian languages) ----
const mlPath = join("out", "multilingual", "latest.json");
if (existsSync(mlPath)) {
  const ml = JSON.parse(readFileSync(mlPath, "utf8")) as {
    source: string;
    items: { language_code: string; language: string; voice: string; translated: string; shielded: string; chunks: string[]; audioFile?: string; transcript?: string; detectedLanguage?: string | null; durationSec?: number; latencyMs: number; ok: boolean; reason?: string }[];
  };
  const mlAudioDir = join(publicAudioDir, "multilingual");
  mkdirSync(mlAudioDir, { recursive: true });
  const items = ml.items.map((it) => {
    let audioFile: string | undefined;
    let peaks: number[] = [];
    if (it.audioFile) {
      const src = join("out", it.audioFile);
      if (existsSync(src)) {
        const dest = join(mlAudioDir, `${it.language_code}.mp3`);
        if (toMp3(src, dest)) {
          audioFile = `audio/multilingual/${it.language_code}.mp3`;
          peaks = peaksOf(src);
        }
      }
    }
    return { ...it, audioFile, peaks };
  });
  const mlOut = { source: ml.source, items };
  assertPublicSafe(mlOut, secrets);
  writeFileSync(join(publicDataDir, "multilingual.json"), JSON.stringify(mlOut, null, 2));
  console.log(`exported multilingual: ${items.filter((i) => i.ok).length}/${items.length} languages ok`);
}

// ---- Baseline comparison (public Bulbul v4 Flash) ----
const baselinePath = join("out", "baseline", "run.json");
if (existsSync(baselinePath)) {
  const b = JSON.parse(readFileSync(baselinePath, "utf8")) as RunResult;
  const baselineOut = {
    runId: b.runId,
    startedAt: b.startedAt,
    model: "Bulbul v4 Flash (public)",
    summary: b.summary,
    cases: b.cases.map((c) => ({
      caseId: c.caseId,
      title: c.title,
      dimension: c.dimension,
      verdict: c.verdict,
      latencyMs: c.latencyMs,
      findings: c.findings.map((f) => ({ rule: f.rule, severity: f.severity, message: redactRequestIds(f.message) })),
    })),
  };
  assertPublicSafe(baselineOut, secrets);
  writeFileSync(join(publicDataDir, "baseline.json"), JSON.stringify(baselineOut, null, 2));
  console.log(`exported baseline: ${b.summary.pass} PASS / ${b.summary.warn} WARN / ${b.summary.fail} FAIL`);
}

// ---- Document AI PDF preflight ----
const pdfPath = join("out", "pdf-preflight", "latest.json");
if (existsSync(pdfPath)) {
  const p = JSON.parse(readFileSync(pdfPath, "utf8")) as {
    source: { file: string; pages: number; blocks: number; layoutTags: string[] };
    preflight: unknown;
    audio: Record<"before" | "after", { ok: boolean; file?: string; text: string; transcript?: string; durationSec?: number; latencyMs?: number; error?: string }>;
  };
  const dir = join(publicAudioDir, "pdf-preflight");
  mkdirSync(dir, { recursive: true });
  const audio: Record<string, unknown> = {};
  for (const key of ["before", "after"] as const) {
    const a = p.audio[key];
    let audioFile: string | undefined;
    let peaks: number[] = [];
    if (a.file) {
      const src = join("out", a.file);
      const dest = join(dir, `${key}.mp3`);
      if (existsSync(src) && toMp3(src, dest)) {
        audioFile = `audio/pdf-preflight/${key}.mp3`;
        peaks = peaksOf(src);
      }
    }
    audio[key] = { ...a, file: undefined, audioFile, peaks };
  }
  const pdfOut = { source: p.source, preflight: p.preflight, audio };
  assertPublicSafe(pdfOut, secrets);
  writeFileSync(join(publicDataDir, "pdf-preflight.json"), JSON.stringify(pdfOut, null, 2));
  console.log("exported Document AI preflight");
}

// ---- Dictate differential (Saaras vs Dictate) ----
const dictatePath = join("out", "dictate", "latest.json");
if (existsSync(dictatePath)) {
  const d = JSON.parse(readFileSync(dictatePath, "utf8")) as {
    items: { id: string; audioFile: string; [k: string]: unknown }[];
  };
  const dir = join(publicAudioDir, "dictate");
  mkdirSync(dir, { recursive: true });
  const items = d.items.map((it) => {
    let audioFile: string | undefined;
    let peaks: number[] = [];
    const src = join("out", it.audioFile);
    if (existsSync(src)) {
      const dest = join(dir, `${it.id}.mp3`);
      if (toMp3(src, dest)) {
        audioFile = `audio/dictate/${it.id}.mp3`;
        peaks = peaksOf(src);
      }
    }
    return { ...it, audioFile, peaks };
  });
  const dictateOut = { items };
  assertPublicSafe(dictateOut, secrets);
  writeFileSync(join(publicDataDir, "dictate.json"), JSON.stringify(dictateOut, null, 2));
  console.log(`exported Dictate differential: ${items.length} clips`);
}

// ---- Token Factory critic ----
const criticPath = join("out", "critic", "latest.json");
if (existsSync(criticPath)) {
  const c = JSON.parse(readFileSync(criticPath, "utf8")) as { report: { verdict: string; model: string }; input: { run: unknown; baseline?: unknown } };
  const criticOut = { report: c.report, run: c.input.run, baseline: c.input.baseline };
  assertPublicSafe(criticOut, secrets);
  writeFileSync(join(publicDataDir, "critic.json"), JSON.stringify(criticOut, null, 2));
  console.log(`exported Token Factory critic: ${c.report.verdict} (${c.report.model})`);
}

// ---- Content Studio dubbing ----
const dubPath = join("out", "dubbing", "latest.json");
if (existsSync(dubPath)) {
  const d = JSON.parse(readFileSync(dubPath, "utf8")) as {
    source: { file: string; durationSec: number; transcript: string };
    languages: { language_code: string; language: string; audioFile?: string; srt?: string; status: string; error?: string }[];
    elapsedMs: number;
    ok: boolean;
    error?: string;
  };
  const dir = join(publicAudioDir, "dubbing");
  mkdirSync(dir, { recursive: true });
  const convert = (srcRel: string, name: string) => {
    const src = srcRel.startsWith("out/") || existsSync(srcRel) ? srcRel : join("out", srcRel);
    const dest = join(dir, `${name}.mp3`);
    if (!existsSync(src) || !toMp3(src, dest)) return { audioFile: undefined as string | undefined, peaks: [] as number[] };
    return { audioFile: `audio/dubbing/${name}.mp3`, peaks: peaksOf(src) };
  };
  const sourceAudio = convert(d.source.file, "source");
  const languages = d.languages.map((l) => {
    const a = l.audioFile ? convert(l.audioFile, l.language_code) : { audioFile: undefined, peaks: [] };
    return { ...l, audioFile: a.audioFile, peaks: a.peaks };
  });
  const dubOut = {
    source: { ...d.source, ...sourceAudio },
    languages,
    elapsedMs: d.elapsedMs,
    ok: d.ok,
    error: d.error,
  };
  assertPublicSafe(dubOut, secrets);
  writeFileSync(join(publicDataDir, "dubbing.json"), JSON.stringify(dubOut, null, 2));
  console.log(`exported Content Studio dubbing: ${languages.filter((l) => l.audioFile).length}/${languages.length} languages`);
}

// ---- Voice Agents (Samvaad) regression suite ----
const voiceAgentPath = join("out", "voice-agent", "latest.json");
if (existsSync(voiceAgentPath)) {
  const va = JSON.parse(readFileSync(voiceAgentPath, "utf8")) as VoiceAgentRun;
  assertPublicSafe(va, secrets);
  writeFileSync(join(publicDataDir, "voice-agent.json"), JSON.stringify(va, null, 2));
  console.log(
    `exported Voice Agents run: ${va.totals.passed}/${va.totals.cases} cases, ${va.totals.behaviorsPassed}/${va.totals.behaviorsGraded} graded behaviours passed, ${va.totals.behaviorsNotGraded} not graded`,
  );
} else {
  console.log("no out/voice-agent/latest.json — keeping the committed voice-agent.json (if any)");
}

// ---- Indus Cowork (release-readiness analyst) ----
const coworkPath = join("out", "cowork", "latest.json");
if (existsSync(coworkPath)) {
  const cowork = JSON.parse(readFileSync(coworkPath, "utf8")) as CoworkRun;
  assertPublicSafe(cowork, secrets);
  writeFileSync(join(publicDataDir, "cowork.json"), JSON.stringify(cowork, null, 2));
  console.log(
    `exported Cowork release brief: ${cowork.verdict} · ${cowork.checks.backed}/${cowork.checks.claims} citations backed${cowork.stale ? " · STALE evidence" : ""}`,
  );
} else {
  console.log("no out/cowork/latest.json — keeping the committed cowork.json (if any)");
}

// ---- Shield rules (baseline + auto) ----
for (const [src, name] of [
  ["data/shield-rules.json", "shield-rules.json"],
  ["data/shield-auto-rules.json", "shield-auto-rules.json"],
] as const) {
  if (existsSync(src)) {
    const parsed = JSON.parse(readFileSync(src, "utf8"));
    assertPublicSafe(parsed, secrets);
    writeFileSync(join(publicDataDir, name), JSON.stringify(parsed, null, 2));
  }
}
console.log("exported shield rules");
