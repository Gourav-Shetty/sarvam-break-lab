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

export async function loadBoard(): Promise<BoardData> {
  const res = await fetch(`${base}data/break-board.json`);
  if (!res.ok) throw new Error(`Could not load break-board.json (HTTP ${res.status})`);
  return (await res.json()) as BoardData;
}

export async function loadShowcase(): Promise<ShowcasePublic | null> {
  const res = await fetch(`${base}data/showcase.json`);
  if (!res.ok) return null;
  return (await res.json()) as ShowcasePublic;
}

export async function loadChaos(): Promise<ChaosPublic | null> {
  const res = await fetch(`${base}data/chaos.json`);
  if (!res.ok) return null;
  return (await res.json()) as ChaosPublic;
}

export async function loadShieldRules(): Promise<ShieldRule[]> {
  const rules: ShieldRule[] = [];
  for (const name of ["shield-rules.json", "shield-auto-rules.json"]) {
    try {
      const res = await fetch(`${base}data/${name}`);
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
