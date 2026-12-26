import type { CaseResult, RunSummary } from "../../../runner/types";
import type { AppliedRule, ShieldRule } from "../../../runner/shield-core";
import type { VoiceAgentRun } from "../../../runner/voice-agent";
import type { CoworkRun } from "../../../runner/cowork";

export interface BoardData {
  runId: string;
  startedAt: string;
  finishedAt: string;
  suiteVersion: string;
  summary: RunSummary;
  cases: CaseResult[];
}

export interface ShowcaseCaption {
  index: number;
  start: number;
  end: number;
  text: string;
  speaker: string;
  tags: string[];
}

export interface ShowcasePublic {
  title: string;
  audioFile: string;
  durationSec: number;
  captions: ShowcaseCaption[];
  lines: {
    line: { id: string; speaker: string; language_code: string; text: string; tags: string[] };
    takes: { take: number; warnings: string[]; verdict: string }[];
    chosenTake: number;
    reason: string;
  }[];
}

export interface Triage {
  severity: number;
  severityLabel: string;
  category: string;
  confidence?: number;
}

export interface ChaosNodePublic {
  id: string;
  parentId: string | null;
  generation: number;
  text: string;
  language_code: string;
  speaker: string;
  trap: string;
  score: number;
  peaks: number[];
  result: CaseResult;
  triage?: Triage;
}

export interface MultilingualItemPublic {
  language_code: string;
  language: string;
  voice: string;
  translated: string;
  shielded: string;
  chunks: string[];
  audioFile?: string;
  peaks: number[];
  transcript?: string;
  detectedLanguage?: string | null;
  durationSec?: number;
  latencyMs: number;
  ok: boolean;
  reason?: string;
}

export interface MultilingualPublic {
  source: string;
  items: MultilingualItemPublic[];
}

export interface BaselinePublic {
  runId: string;
  startedAt: string;
  model: string;
  summary: RunSummary;
  cases: { caseId: string; title: string; dimension: string; verdict: string; latencyMs: number; findings: { rule: string; severity: string; message: string }[] }[];
}

export interface PdfHazard {
  rule: string;
  label: string;
  count: number;
  examples: string[];
}

export interface PdfAudio {
  ok: boolean;
  text: string;
  transcript?: string;
  durationSec?: number;
  latencyMs?: number;
  error?: string;
  audioFile?: string;
  peaks: number[];
}

export interface PdfPreflightPublic {
  source: { file: string; pages: number; blocks: number; layoutTags: string[] };
  preflight: {
    pages: number;
    blocks: number;
    raw: string;
    shielded: string;
    chunks: string[];
    applied: { ruleId: string; description: string; before: string; after: string }[];
    hazards: PdfHazard[];
    stats: { rawChars: number; shieldedChars: number; chunks: number; htmlTags: number; inrAmounts: number; urls: number; emoji: number; tableBlocks: number };
  };
  audio: { before: PdfAudio; after: PdfAudio };
}

export interface DictateItemPublic {
  id: string;
  title: string;
  language_code: string;
  mode?: string;
  audioFile?: string;
  peaks: number[];
  saaras: string;
  dictateTranscript: string;
  dictateText: string;
  corrections: { heard: string; wrote: string; source: string }[];
  degraded: string | null;
  changed: boolean;
  change?: string;
  note?: string;
  latencyMs: number;
  ok: boolean;
  error?: string;
}

export interface DictatePublic {
  items: DictateItemPublic[];
}

export interface CriticPublic {
  report: {
    model: string;
    verdict: "ship" | "ship-with-caveats" | "block";
    summary: string;
    strengths: string[];
    risks: string[];
    fixes: { nodeId: string; verdict: "ship" | "revise" | "reject"; reason: string }[];
    latencyMs: number;
  };
  run: { total: number; breaks: number; maxScore: number; generations: number };
  baseline?: { pass: number; warn: number; fail: number; total: number };
}

export interface DubbingPublic {
  source: { file: string; durationSec: number; transcript: string; audioFile?: string; peaks: number[] };
  languages: { language_code: string; language: string; audioFile?: string; peaks: number[]; srt?: string; status: string; error?: string }[];
  elapsedMs: number;
  ok: boolean;
  error?: string;
}

export type VoiceAgentPublic = VoiceAgentRun;

export type CoworkPublic = CoworkRun;

export interface ImmunizedPublic {
  nodeId: string;
  rule: ShieldRule | null;
  coveredBy?: string[];
  shielded: string;
  chunks: string[];
  applied: AppliedRule[];
  elapsedMs: number;
  before: { score: number; result: CaseResult; peaks: number[] };
  after: { score: number; result: CaseResult; peaks: number[] };
}

export interface ChaosPublic {
  runId: string;
  startedAt: string;
  finishedAt: string;
  summary: {
    total: number;
    breaks: number;
    maxScore: number;
    byGeneration: { generation: number; count: number; maxScore: number }[];
  };
  nodes: ChaosNodePublic[];
  immunized: ImmunizedPublic[];
}

const base = import.meta.env.BASE_URL;
// Data files change on every deploy; revalidate instead of trusting the HTTP cache.
const fresh: RequestInit = { cache: "no-cache" };

export async function loadBoard(): Promise<BoardData> {
  const res = await fetch(`${base}data/break-board.json`, fresh);
  if (!res.ok) throw new Error(`Could not load break-board.json (HTTP ${res.status})`);
  return (await res.json()) as BoardData;
}

export async function loadShowcase(): Promise<ShowcasePublic | null> {
  const res = await fetch(`${base}data/showcase.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as ShowcasePublic;
}

export async function loadChaos(): Promise<ChaosPublic | null> {
  const res = await fetch(`${base}data/chaos.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as ChaosPublic;
}

export async function loadMultilingual(): Promise<MultilingualPublic | null> {
  const res = await fetch(`${base}data/multilingual.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as MultilingualPublic;
}

export async function loadBaseline(): Promise<BaselinePublic | null> {
  const res = await fetch(`${base}data/baseline.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as BaselinePublic;
}

export async function loadPdfPreflight(): Promise<PdfPreflightPublic | null> {
  const res = await fetch(`${base}data/pdf-preflight.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as PdfPreflightPublic;
}

export async function loadDictate(): Promise<DictatePublic | null> {
  const res = await fetch(`${base}data/dictate.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as DictatePublic;
}

export async function loadCritic(): Promise<CriticPublic | null> {
  const res = await fetch(`${base}data/critic.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as CriticPublic;
}

export async function loadDubbing(): Promise<DubbingPublic | null> {
  const res = await fetch(`${base}data/dubbing.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as DubbingPublic;
}

export async function loadVoiceAgent(): Promise<VoiceAgentPublic | null> {
  const res = await fetch(`${base}data/voice-agent.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as VoiceAgentPublic;
}

export async function loadCowork(): Promise<CoworkPublic | null> {
  const res = await fetch(`${base}data/cowork.json`, fresh);
  if (!res.ok) return null;
  return (await res.json()) as CoworkPublic;
}

export async function loadShieldRules(): Promise<ShieldRule[]> {
  const rules: ShieldRule[] = [];
  for (const name of ["shield-rules.json", "shield-auto-rules.json"]) {
    try {
      const res = await fetch(`${base}data/${name}`, fresh);
      if (!res.ok) continue;
      const json = (await res.json()) as { rules?: ShieldRule[] };
      if (Array.isArray(json.rules)) rules.push(...json.rules);
    } catch {
      // ignore missing rules file
    }
  }
  return rules;
}

export function audioUrl(audioFile: string): string {
  return `${base}${audioFile}`;
}
