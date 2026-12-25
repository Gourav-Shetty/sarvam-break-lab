import type { CaseResult, RunSummary } from "../../../runner/types";
import type { AppliedRule, ShieldRule } from "../../../runner/shield-core";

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
