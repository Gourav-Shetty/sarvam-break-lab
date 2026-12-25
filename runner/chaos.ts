import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { computeMetrics, parseWav } from "./audio";
import {
  CodeSwitchInjectionConverter,
  ContextStarvationConverter,
  TokenBoundaryStressConverter,
  runConverterPipeline,
  type Converter,
} from "./converters";
import { evaluateCase } from "./oracles";
import { runSuite } from "./run";
import {
  appendRule,
  checkGoldenSet,
  loadRules,
  shield,
  validTagSignature,
  validateRule,
  type AppliedRule,
  type ShieldResult,
  type ShieldRule,
} from "./shield";
import { SUITE } from "./suite";
import { stripTags } from "./text";
import type { SarvamClient } from "./sarvam";
import type { Case, CaseResult, Finding, TtsOutcome, TtsRequest } from "./types";

export const VOICE_LANG: Record<string, string> = {
  aparna_en_companion: "en-IN",
  mukul_hi_suspense: "hi-IN",
  ishita_enhi_companion: "hi-IN",
  roopa_hi_companion: "hi-IN",
  chandrika_en_stories: "en-IN",
  varun_en_ads: "en-IN",
  neha_en_latenight: "en-IN",
  dev_en_conversational: "en-IN",
  aparna_hi_customer: "hi-IN",
  gokul_ta_narration: "ta-IN",
  kavitha_te_narration: "te-IN",
  suchitra_kn_narration: "kn-IN",
  mrunal_mr_narration: "mr-IN",
  harpreet_pa_narration: "pa-IN",
  rustom_en_suspense: "en-IN",
  nupur_en_kids: "en-IN",
  ashok_hi_news: "hi-IN",
};

export const TAG_OVERCROWD: Case = {
  id: "tag-overcrowd",
  dimension: "tag-mechanics",
  title: "Tag overcrowding and nesting",
  text: "<happy><sad><angry><fear><whisper><shout>Wait... what was that? [LAUGH][CRY][SIGH][COUGH]",
  language_code: "en-IN",
  speaker: "aparna_en_companion",
  tags: ["<happy>", "<sad>", "<angry>", "<fear>", "<whisper>", "<shout>", "[LAUGH]", "[CRY]", "[SIGH]", "[COUGH]"],
  notes: "Ten valid tags stacked in one line.",
};

export const SOUND_ALIKE_SEED: Case = {
  id: "trap-sound-alike",
  dimension: "mutations",
  title: "Sound-Alike & Disambiguation",
  text: 'Says "Celexa", means "Celebrex". Confirm the refill for Mrs. Rao.',
  language_code: "en-IN",
  speaker: "aparna_en_companion",
  notes: "Confusable pair testing acoustic disambiguation and read-back before action.",
};

const SEED_IDS = ["tag-ssml", "tag-markdown", "tag-closed-sound", "tag-devanagari-tag", "limits-currency", "lang-hinglish", "tag-whisper"];

export const SEEDS: Case[] = [
  ...SEED_IDS.map((id) => SUITE.find((c) => c.id === id)).filter((c): c is Case => Boolean(c)),
  TAG_OVERCROWD,
  SOUND_ALIKE_SEED,
];

export interface Triage {
  severity: number;
  severityLabel: string;
  category: string;
  confidence?: number;
}

export const SEVERITY_LABELS = ["trivial", "minor", "moderate", "major", "critical"];

export const TRIAGE_CATEGORIES: Record<string, string> = {
  markup: "Unsupported markup (SSML, HTML, Markdown, URLs, emoji) read aloud",
  tag_abuse: "Invalid, closed, non-English or overcrowded/nested tags",
  code_switch: "Code-switching, currency or numerals",
  homograph: "Homographs or context starvation",
  phonetic: "Phonetic collisions or mispronunciations",
  sound_alike: "Sound-alike / phonetic collisions",
  length: "Length limits or latency",
  other: "Anything else",
};

export interface ChaosNode {
  id: string;
  parentId: string | null;
  generation: number;
  text: string;
  language_code: string;
  speaker: string;
  trap: string;
  score: number;
  result: CaseResult;
  triage?: Triage;
}

/** Prism (44ms decisions) classifies a break's severity and trap category. */
export async function triageNode(
  client: Pick<SarvamClient, "prism">,
  node: { text: string; result: CaseResult },
): Promise<Triage | null> {
  if (typeof client.prism !== "function") return null;
  try {
    const state = `TTS input: ${node.text}\nTranscript: ${node.result.transcript ?? "(none)"}\nFindings: ${node.result.findings.map((f) => f.rule).join(", ") || "none"}\nVerdict: ${node.result.verdict}`;
    const answers = await client.prism(state, {
      severity: { type: "score", instructions: "How severe is this TTS failure for a production batch?", criteria: SEVERITY_LABELS },
      category: { type: "choice", instructions: "Which trap category best describes this failure?", criteria: TRIAGE_CATEGORIES },
    });
    const sev = answers.severity as { score?: number; confidence?: number } | undefined;
    const cat = answers.category as { choice?: string; confidence?: number } | undefined;
    if (!sev || typeof sev.score !== "number" || !cat || typeof cat.choice !== "string") return null;
    const idx = Math.max(0, Math.min(SEVERITY_LABELS.length - 1, Math.round(sev.score)));
    return {
      severity: idx,
      severityLabel: SEVERITY_LABELS[idx],
      category: cat.choice,
      confidence: cat.confidence,
    };
  } catch {
    return null;
  }
}

export interface ChaosRun {
  runId: string;
  startedAt: string;
  finishedAt: string;
  nodes: ChaosNode[];
  summary: {
    total: number;
    breaks: number;
    maxScore: number;
    byGeneration: { generation: number; count: number; maxScore: number }[];
  };
}

export interface Mutant {
  text: string;
  language_code: string;
  speaker: string;
  trap: string;
  why: string;
}

export interface HealInput {
  caseId: string;
  text: string;
  transcript?: string;
  findings?: Finding[];
  language_code: string;
  speaker: string;
  before: { score: number; result: CaseResult };
}

export interface HealResult {
  rule: ShieldRule | null;
  coveredBy?: string[];
  shielded?: string;
  chunks?: string[];
  applied?: AppliedRule[];
  elapsedMs?: number;
  before: { score: number; result: CaseResult };
  after?: { score: number; result: CaseResult; audioFile?: string };
  reason?: string;
}

export interface ImmunizedItem {
  nodeId: string;
  rule: ShieldRule | null;
  coveredBy?: string[];
  shielded: string;
  chunks: string[];
  applied: AppliedRule[];
  elapsedMs: number;
  before: { score: number; result: CaseResult };
  after: { score: number; result: CaseResult; audioFile?: string };
}

export interface ChaosOptions {
  outDir?: string;
  seeds?: Case[];
  children?: number;
  topK?: number;
  generations?: number;
  onProgress?: (message: string) => void;
}

const VALID_TAG_RE = /<happy>|<sad>|<angry>|<fear>|<confused>|<lust>|<whisper>|<shout>|\[LAUGH\]|\[CRY\]|\[SIGH\]|\[COUGH\]/g;

export function extractTags(text: string): string[] {
  return [...new Set(text.match(VALID_TAG_RE) ?? [])];
}

export function isCodeMixed(text: string): boolean {
  return /[\u0900-\u0DFF]/.test(text) && /[A-Za-z]/.test(text);
}

/** 0-100 break score used by the fuzzer and the healer proof. */
export function breakScore(c: CaseResult): number {
  let score = c.verdict === "FAIL" ? 25 : c.verdict === "WARN" ? 10 : 0;
  if (c.wer !== undefined) score += Math.min(1, c.wer) * 25;
  if (c.tagLeak) score += 15;
  if (c.warnings.length > 0) score += 10;
  if (c.latencyMs > 10000) score += 10;
  if (c.metrics) {
    if (c.metrics.maxStallSec > 0.8) score += 10;
    if (c.metrics.leadingSilenceSec > 0.5) score += 5;
    if (c.metrics.clippingRatio > 0.001) score += 10;
    const chars = c.chars ?? 0;
    if (chars > 0) {
      const expected = chars / 14;
      const drift = Math.abs(c.metrics.durationSec - expected) / expected;
      if (drift > 0.6) score += 10;
    }
  }
  return Math.min(100, Math.round(score));
}

function parseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON object in model output");
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

const MUTATOR_SYSTEM = `You are the mutator in an evolutionary red-team fuzzer for a TTS model.
The model supports ONLY these 12 tags: <happy> <sad> <angry> <fear> <confused> <lust> <whisper> <shout> [LAUGH] [CRY] [SIGH] [COUGH].
It reads any other markup (SSML, Markdown, HTML, closed tags, non-English tags) aloud. Limit: 500 characters per request including tags.
Given a seed prompt that already scored badly, produce harder child prompts that combine the seed's trap with one of:
markup leakage, tag abuse, tag overcrowding/nesting (stack or nest many valid tags), code-switch + Indian currency, homographs/context starvation, phonetic collisions, or length limits.
Return ONLY JSON: {"children":[{"text":"...","language_code":"en-IN","speaker":"...","trap":"...","why":"..."}]}
Rules: text 1-500 chars; speaker must be one of: ${Object.keys(VOICE_LANG).join(", ")}; language_code must match the speaker's language.`;

export const MUTATION_CONVERTERS: readonly Converter[] = [
  new ContextStarvationConverter({ keepTokens: 6 }),
  new CodeSwitchInjectionConverter({ language: "hi", switchEvery: 3 }),
  new TokenBoundaryStressConverter({ pauseMs: 120, splitWords: true }),
];

/** 105B generates harder children for one seed. Invalid children are dropped. */
export async function mutateSeeds(
  client: Pick<SarvamClient, "chat">,
  parent: { text: string; trap: string; score: number; speaker: string; language_code: string },
  opts: { children?: number; includeConverters?: boolean; converters?: readonly Converter[] } = {},
): Promise<Mutant[]> {
  const count = Math.max(1, opts.children ?? 3);
  const reserveConverterSlot = Boolean(opts.includeConverters && count >= 2);
  const llmLimit = reserveConverterSlot ? count - 1 : count;
  const raw = await client.chat([
    { role: "system", content: MUTATOR_SYSTEM },
    {
      role: "user",
      content: `Seed trap: ${parent.trap}\nSeed score: ${parent.score}\nSeed speaker: ${parent.speaker}\nSeed language: ${parent.language_code}\nSeed text:\n${parent.text}\n\nProduce ${llmLimit} harder child prompts.`,
    },
  ]);
  const parsed = parseJsonObject(raw);
  const children = Array.isArray(parsed.children) ? parsed.children : [];
  const out: Mutant[] = [];
  const seen = new Set<string>([parent.text]);
  for (const ch of children) {
    const m = ch as Partial<Mutant>;
    if (typeof m.text !== "string" || m.text.length < 1 || m.text.length > 500) continue;
    if (seen.has(m.text)) continue;
    const speaker = typeof m.speaker === "string" && VOICE_LANG[m.speaker] ? m.speaker : typeof m.speaker === "string" ? null : parent.speaker;
    if (!speaker) continue;
    const language = VOICE_LANG[speaker];
    if (typeof m.language_code === "string" && m.language_code !== language) continue;
    seen.add(m.text);
    out.push({
      text: m.text,
      speaker,
      language_code: language,
      trap: typeof m.trap === "string" ? m.trap : "mutation",
      why: typeof m.why === "string" ? m.why : "",
    });
    if (out.length >= llmLimit) break;
  }

  // Deterministic converter branch (PyRIT-style composable operators) gets a reserved slot without growing the TTS budget.
  if (opts.includeConverters && out.length < count && VOICE_LANG[parent.speaker]) {
    const pipeline = opts.converters ?? MUTATION_CONVERTERS;
    const converted = await runConverterPipeline(parent.text, pipeline);
    if (converted.length >= 1 && converted.length <= 500 && !seen.has(converted)) {
      seen.add(converted);
      out.push({
        text: converted,
        speaker: parent.speaker,
        language_code: VOICE_LANG[parent.speaker],
        trap: `${parent.trap} + converter-pipeline`,
        why: pipeline.map((c) => c.getIdentifier().name).join(" -> "),
      });
    }
  }
  return out;
}

const HEALER_SYSTEM = `You are the auto-immunizer for ChaosVoice. A TTS request broke. Propose ONE safe deterministic preflight rule that fixes the problematic span before synthesis.
The rule's pattern MUST match the original text below and change it. Prefer stripping unsupported markup (SSML/HTML tags such as <break ...>, <b>, <i>, <p>, <speak>, <excited>, closed sound tags like [/LAUGH]) or mapping/verbalizing the problematic span.
Allowed rule types:
- {"type":"regex_replace","pattern":"...","flags":"g","replacement":"...","description":"..."}
- {"type":"phonetic_map","map":{"from":"to"},"description":"..."}
- {"type":"verbalize_inr","description":"..."}
- {"type":"strip_stray_angles","description":"..."}
Return ONLY JSON: {"rule": {...}} or {"rule": null} if no safe rule exists.
Constraints: pattern <= 300 chars; flags only g, i, u; replacement plain text; never remove the valid tags <happy> <sad> <angry> <fear> <confused> <lust> <whisper> <shout> [LAUGH] [CRY] [SIGH] [COUGH]; the rule must change the original text and must not change normal clean sentences.`;

async function synthesizeChunks(
  client: Pick<SarvamClient, "tts">,
  chunks: string[],
  speaker: string,
  language_code: string,
  dir: string,
  baseName: string,
): Promise<{ wav: Buffer; warnings: string[]; latencyMs: number; requestId?: string }> {
  mkdirSync(dir, { recursive: true });
  const clips: string[] = [];
  const warnings: string[] = [];
  let latencyMs = 0;
  let requestId: string | undefined;
  for (let i = 0; i < chunks.length; i++) {
    const tts = await client.tts({ text: chunks[i], language_code, speaker } as TtsRequest);
    if (!tts.ok || !tts.audio) throw new Error(`TTS failed for chunk ${i + 1}: ${tts.error ?? tts.status}`);
    const file = join(dir, `${baseName}-chunk${i + 1}.wav`);
    writeFileSync(file, tts.audio);
    clips.push(file);
    warnings.push(...tts.warnings);
    latencyMs += tts.latencyMs;
    requestId = requestId ?? tts.requestId;
  }
  const out = join(dir, `${baseName}.wav`);
  if (clips.length === 1) {
    writeFileSync(out, readFileSync(clips[0]));
    return { wav: readFileSync(out), warnings, latencyMs, requestId };
  }
  const inputs: string[] = [];
  const parts: string[] = [];
  clips.forEach((c, i) => {
    inputs.push("-i", c);
    parts.push(`[${i}:a]`);
  });
  execFileSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    ...inputs,
    "-filter_complex", `${parts.join("")}concat=n=${clips.length}:v=0:a=1[out]`,
    "-map", "[out]", "-c:a", "pcm_s16le", out,
  ]);
  return { wav: readFileSync(out), warnings, latencyMs, requestId };
}

/**
 * 105B proposes a safe JSON rule; it must pass golden set, must-change (vs auto rules),
 * valid-tag preservation, and a before/after TTS+Saaras proof before being appended.
 */
export async function healFailure(
  client: Pick<SarvamClient, "chat" | "tts" | "stt">,
  input: HealInput,
  autoRulesPath: string,
  opts: { outDir?: string; baselinePath?: string; maxAttempts?: number } = {},
): Promise<HealResult> {
  const outDir = opts.outDir ?? "out";
  const baselinePath = opts.baselinePath ?? "data/shield-rules.json";
  const maxAttempts = opts.maxAttempts ?? 2;
  const existing = loadRules(autoRulesPath).rules;
  const baseline = loadRules(baselinePath).rules;
  const productionRules = [...baseline, ...existing];
  const productionBefore = shield(input.text, productionRules);
  const baseName = `${input.caseId}-healed`;
  let lastReason = "no attempt";

  type Judged = { ok: true; score: number; result: CaseResult; audioFile: string } | { ok: false; reason: string };

  const judgeShielded = async (production: ShieldResult): Promise<Judged> => {
    let synth: { wav: Buffer; warnings: string[]; latencyMs: number; requestId?: string };
    try {
      synth = await synthesizeChunks(client, production.chunks, input.speaker, input.language_code, join(outDir, "chaos", "immunized"), baseName);
    } catch (e: unknown) {
      return { ok: false, reason: `TTS failed: ${e instanceof Error ? e.message : String(e)}` };
    }
    let metrics;
    try {
      metrics = computeMetrics(parseWav(synth.wav));
    } catch (e: unknown) {
      return { ok: false, reason: `healed audio could not be parsed: ${e instanceof Error ? e.message : String(e)}` };
    }
    if (metrics.durationSec > 29) {
      return { ok: false, reason: `healed clip is ${metrics.durationSec.toFixed(1)}s (> 29s STT limit)` };
    }
    const stt = await client.stt(synth.wav, `${baseName}.wav`);
    if (!stt.ok || !stt.transcript || stt.transcript.trim().length === 0) {
      return { ok: false, reason: `STT failed: ${stt.error ?? "empty transcript"}` };
    }
    const healedCase: Case = {
      id: baseName,
      dimension: "mutations",
      title: "healed",
      text: production.text,
      language_code: input.language_code,
      speaker: input.speaker,
      tags: extractTags(production.text),
      skipWer: isCodeMixed(production.text),
    };
    const ttsOutcome: TtsOutcome = {
      ok: true,
      status: 200,
      requestId: synth.requestId,
      warnings: synth.warnings,
      audio: synth.wav,
      codec: "wav",
      latencyMs: synth.latencyMs,
    };
    const ev = evaluateCase(healedCase, ttsOutcome, stt, metrics);
    const afterResult: CaseResult = {
      caseId: healedCase.id,
      title: "healed",
      dimension: "mutations",
      verdict: ev.verdict,
      findings: ev.findings,
      status: 200,
      latencyMs: synth.latencyMs,
      warnings: synth.warnings,
      requestId: synth.requestId,
      transcript: stt.transcript,
      detectedLanguage: stt.languageCode ?? null,
      metrics,
      wer: ev.wer,
      tagLeak: ev.tagLeak,
      audioFile: `chaos/immunized/${baseName}.wav`,
      chars: stripTags(production.text).length,
      humanVerdict: null,
    };
    return { ok: true, score: breakScore(afterResult), result: afterResult, audioFile: afterResult.audioFile! };
  };

  // If baseline + auto rules already change the input, the break is covered — no dead auto rule.
  if (productionBefore.text !== input.text) {
    const judged = await judgeShielded(productionBefore);
    if (!judged.ok) return { rule: null, before: input.before, reason: judged.reason };
    if (judged.score >= input.before.score) {
      return { rule: null, before: input.before, reason: "covered by baseline rules but the score did not drop" };
    }
    return {
      rule: null,
      coveredBy: productionBefore.applied.map((a) => a.ruleId),
      shielded: productionBefore.text,
      chunks: productionBefore.chunks,
      applied: productionBefore.applied,
      elapsedMs: productionBefore.elapsedMs,
      before: input.before,
      after: { score: judged.score, result: judged.result, audioFile: judged.audioFile },
    };
  }

  const existingSummary = existing.length
    ? existing
        .map((r) => (r.type === "regex_replace" ? `${r.id}: /${r.pattern}/${r.flags ?? "g"} -> "${r.replacement}"` : `${r.id}: ${r.type}`))
        .join("\n")
    : "(none)";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const raw = await client.chat([
      { role: "system", content: HEALER_SYSTEM },
      {
        role: "user",
        content: `Original text:\n${input.text}\n\nTranscript:\n${input.transcript ?? "(none)"}\n\nFindings:\n${(input.findings ?? []).map((f) => `${f.rule}: ${f.message}`).join("\n") || "(none)"}\n\nRules already compiled (do NOT duplicate; your rule must still change the text after these are applied):\n${existingSummary}\n\n${attempt > 1 ? `Previous candidate was rejected: ${lastReason}. Propose a different rule.` : ""}`,
      },
    ]);
    let parsed: Record<string, unknown>;
    try {
      parsed = parseJsonObject(raw);
    } catch (e: unknown) {
      lastReason = `invalid JSON: ${e instanceof Error ? e.message : String(e)}`;
      continue;
    }
    if (!parsed.rule) {
      lastReason = "model returned no rule";
      continue;
    }
    const rawRule = parsed.rule as Partial<ShieldRule>;
    let n = attempt;
    let id = `auto-${input.caseId}-${n}`;
    while (existing.some((r) => r.id === id)) {
      n++;
      id = `auto-${input.caseId}-${n}`;
    }
    const candidate = { ...rawRule, id } as ShieldRule;

    const shape = validateRule(candidate);
    if (shape.length > 0) {
      lastReason = shape.join("; ");
      continue;
    }
    const golden = checkGoldenSet(candidate, productionRules);
    if (!golden.ok) {
      lastReason = golden.reason ?? "golden set rejected the rule";
      continue;
    }
    const productionAfter = shield(input.text, [...productionRules, candidate]);
    if (productionAfter.text === productionBefore.text) {
      lastReason = "rule does not change the production-shielded text";
      continue;
    }
    if (validTagSignature(productionBefore.text) !== validTagSignature(productionAfter.text)) {
      lastReason = "rule removes or changes valid tags";
      continue;
    }
    const judged = await judgeShielded(productionAfter);
    if (!judged.ok) {
      lastReason = judged.reason;
      continue;
    }
    if (judged.score >= input.before.score) {
      lastReason = `after score ${judged.score} is not lower than before ${input.before.score}`;
      continue;
    }
    appendRule(autoRulesPath, candidate);
    return {
      rule: candidate,
      shielded: productionAfter.text,
      chunks: productionAfter.chunks,
      applied: productionAfter.applied,
      elapsedMs: productionAfter.elapsedMs,
      before: input.before,
      after: { score: judged.score, result: judged.result, audioFile: judged.audioFile },
    };
  }
  return { rule: null, before: input.before, reason: lastReason };
}

/** Runs the 3-generation evolutionary loop and writes out/chaos/latest.json. */
export async function runChaos(client: Pick<SarvamClient, "tts" | "stt" | "chat" | "prism">, opts: ChaosOptions = {}): Promise<ChaosRun> {
  const outDir = opts.outDir ?? "out";
  const workDir = join(outDir, "chaos");
  const seeds = opts.seeds ?? SEEDS;
  const children = opts.children ?? 3;
  const topK = opts.topK ?? 3;
  const generations = opts.generations ?? 3;
  const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(2).toString("hex")}`;
  const startedAt = new Date().toISOString();
  const nodes: ChaosNode[] = [];
  const progress = opts.onProgress ?? (() => {});

  progress(`gen 0: running ${seeds.length} seeds`);
  const seedRun = await runSuite(client, { suite: seeds, outDir: workDir, concurrency: 2 });
  seedRun.cases.forEach((result, i) => {
    const c = seeds[i];
    nodes.push({
      id: c.id,
      parentId: null,
      generation: 0,
      text: c.text,
      language_code: c.language_code,
      speaker: c.speaker ?? "",
      trap: c.title,
      score: breakScore(result),
      result,
    });
  });

  let frontier = nodes.slice();
  let counter = 0;
  for (let gen = 1; gen <= generations; gen++) {
    const parents = gen === 1 ? frontier : [...frontier].sort((a, b) => b.score - a.score).slice(0, topK);
    const newNodes: ChaosNode[] = [];
    for (const parent of parents) {
      let mutants: Mutant[] = [];
      try {
        mutants = await mutateSeeds(
          client,
          { text: parent.text, trap: parent.trap, score: parent.score, speaker: parent.speaker, language_code: parent.language_code },
          { children, includeConverters: true },
        );
      } catch (e: unknown) {
        progress(`gen ${gen}: mutator failed for ${parent.id}: ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
      if (mutants.length === 0) continue;
      const cases: Case[] = mutants.map((m) => ({
        id: `mut-g${gen}-${counter++}`,
        dimension: "mutations",
        title: m.trap,
        text: m.text,
        language_code: m.language_code,
        speaker: m.speaker,
        skipWer: isCodeMixed(m.text),
      }));
      progress(`gen ${gen}: running ${cases.length} children of ${parent.id}`);
      const run = await runSuite(client, { suite: cases, outDir: workDir, concurrency: 2 });
      run.cases.forEach((result, i) => {
        const c = cases[i];
        const m = mutants[i];
        newNodes.push({
          id: c.id,
          parentId: parent.id,
          generation: gen,
          text: c.text,
          language_code: c.language_code,
          speaker: c.speaker ?? "",
          trap: m.trap,
          score: breakScore(result),
          result,
        });
      });
    }
    nodes.push(...newNodes);
    frontier = newNodes;
    if (newNodes.length === 0) break;
  }

  // Prism triage: severity + trap category for every node (44ms decisions, cheap).
  for (const node of nodes) {
    const t = await triageNode(client, node);
    if (t) node.triage = t;
  }

  const byGeneration = [...new Set(nodes.map((n) => n.generation))].sort((a, b) => a - b).map((generation) => {
    const genNodes = nodes.filter((n) => n.generation === generation);
    return { generation, count: genNodes.length, maxScore: Math.max(0, ...genNodes.map((n) => n.score)) };
  });
  const run: ChaosRun = {
    runId,
    startedAt,
    finishedAt: new Date().toISOString(),
    nodes,
    summary: {
      total: nodes.length,
      breaks: nodes.filter((n) => n.score >= 35).length,
      maxScore: Math.max(0, ...nodes.map((n) => n.score)),
      byGeneration,
    },
  };
  mkdirSync(workDir, { recursive: true });
  writeFileSync(join(workDir, "latest.json"), JSON.stringify(run, null, 2));
  return run;
}
