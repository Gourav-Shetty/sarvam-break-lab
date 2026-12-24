import type { CaseResult, RunSummary } from "../../../runner/types";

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

export function audioUrl(audioFile: string): string {
  return `${base}${audioFile}`;
}
