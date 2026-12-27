import type { AppliedRule } from "../../../runner/shield-core";
import type { ChaosPublic, ImmunizedPublic } from "./data";

/** Hero specimen tabs, in display order. The first is the cleanest audible win (WER 4.00 -> 0, 10.24s -> 2.48s). */
export interface HeroSpecimenMeta {
  nodeId: string;
  tab: string;
  trap: string;
}

export const HERO_SPECIMENS: HeroSpecimenMeta[] = [
  { nodeId: "mut-g1-0", tab: "01 SSML + TAGS", trap: "SSML break tag + escaped quotes + nested emotion tags" },
  { nodeId: "mut-g2-28", tab: "02 HINGLISH + RUPEE", trap: "Hinglish + rupee amount (Rs 500)" },
  { nodeId: "mut-g2-33", tab: "03 MARKDOWN + HTML", trap: "Markdown + HTML tags" },
];

export interface HeroClip {
  audioFile: string;
  peaks: number[];
  durationSec: number;
  leadingSilenceSec: number;
  transcript: string;
  lang: string;
  wer: number | null;
}

export interface HeroSpecimen {
  nodeId: string;
  tab: string;
  trap: string;
  raw: string;
  shielded: string;
  before: HeroClip;
  after: HeroClip;
  ruleIds: string[];
  /** The real shield passes recorded for this specimen (used to map diff hunks to rule labels). */
  applied: AppliedRule[];
}

export interface HeroLedger {
  traps: number | null;
  breaks: number | null;
  languages: number;
  runtimeLabel: string | null;
  runtimeMaxMs: number | null;
}

function clip(src: ImmunizedPublic["before"]): HeroClip {
  const result = src.result;
  return {
    audioFile: result.audioFile ?? "",
    peaks: Array.isArray(src.peaks) ? src.peaks.filter((v) => typeof v === "number" && Number.isFinite(v)) : [],
    durationSec: Number(result.metrics?.durationSec ?? 0),
    leadingSilenceSec: Number(result.metrics?.leadingSilenceSec ?? 0),
    transcript: result.transcript ?? "",
    lang: result.detectedLanguage ?? "en-IN",
    wer: typeof result.wer === "number" && Number.isFinite(result.wer) ? result.wer : null,
  };
}

/** Picks the hero specimens from chaos.json's real before/after evidence. Missing node ids are skipped, never faked. */
export function selectHeroSpecimens(chaos: ChaosPublic | null | undefined, meta: HeroSpecimenMeta[] = HERO_SPECIMENS): HeroSpecimen[] {
  if (!chaos || !Array.isArray(chaos.immunized)) return [];
  const out: HeroSpecimen[] = [];
  for (const m of meta) {
    const im = chaos.immunized.find((x) => x.nodeId === m.nodeId);
    if (!im) continue;
    const node = chaos.nodes?.find((n) => n.id === m.nodeId);
    const raw = node?.text ?? im.applied?.[0]?.before ?? im.shielded;
    const covered = im.coveredBy && im.coveredBy.length > 0 ? im.coveredBy : (im.applied ?? []).map((a) => a.ruleId);
    out.push({
      nodeId: m.nodeId,
      tab: m.tab,
      trap: m.trap,
      raw,
      shielded: im.shielded,
      before: clip(im.before),
      after: clip(im.after),
      ruleIds: [...new Set(covered)],
      applied: Array.isArray(im.applied) ? im.applied : [],
    });
  }
  return out;
}

/** Ledger metrics read straight from the chaos run. Runtime is the slowest recorded shield pass across immunized nodes. */
export function heroLedger(chaos: ChaosPublic | null | undefined, languageCount: number): HeroLedger {
  const languages = Number.isFinite(languageCount) ? languageCount : 0;
  if (!chaos) return { traps: null, breaks: null, languages, runtimeLabel: null, runtimeMaxMs: null };
  const times = (chaos.immunized ?? [])
    .map((i) => i.elapsedMs)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const runtimeMaxMs = times.length > 0 ? Math.max(...times) : null;
  const runtimeLabel = runtimeMaxMs == null ? null : runtimeMaxMs < 1 ? "<1MS" : `${runtimeMaxMs.toFixed(1)}MS`;
  return {
    traps: chaos.summary?.total ?? null,
    breaks: chaos.summary?.breaks ?? null,
    languages,
    runtimeLabel,
    runtimeMaxMs,
  };
}

/** Readout for the console deck. `ms` is measured live with performance.now() around shield(text). */
export function shieldReadout(ms: number | null): string {
  const value = ms != null && Number.isFinite(ms) ? `${ms.toFixed(2)}ms` : "…";
  return `${value} · 0 LLM calls · REST-ready`;
}

export interface DiffPart {
  kind: "same" | "trap";
  raw: string;
  clean: string;
  ruleIds: string[];
  annotation: string | null;
}

export interface HeroDiff {
  parts: DiffPart[];
  /** Individual annotation labels in order of first appearance (used by the mobile tag strip). */
  labels: string[];
}

const RULE_LABELS: Record<string, string> = {
  "ssml-break": "SPOKEN LITERALLY",
  "strip-escaped-quotes": "SPOKEN LITERALLY",
  "inr-amounts": "DIGIT DRIFT",
  "markdown-bold": "MARKUP LEAK",
  "markdown-italic-star": "MARKUP LEAK",
  "markdown-italic-underscore": "MARKUP LEAK",
  "strip-html": "TAG LEAK",
  "strip-code-fences": "MARKUP LEAK",
  "strip-markdown-links": "LINK TRAP",
  "decode-html-entities": "MARKUP LEAK",
  "strip-invisible": "HIDDEN CHAR",
  "strip-urls": "LINK TRAP",
  "strip-emoji": "EMOJI",
  "strip-unknown-bracket-tags": "TAG LEAK",
  "strip-stray-angles": "TAG LEAK",
  "closed-sound-tag": "TAG LEAK",
  "devanagari-tags": "TAG MAPPED",
  "phonetic-map": "PHONETIC TRAP",
  "collapse-spaces": "EXTRA SPACES",
};

export function labelForRule(ruleId: string): string {
  return RULE_LABELS[ruleId] ?? "TRAP";
}

/** Annotation groups merge trap hunks separated by at most this many characters of unchanged text (≈ annotation width). */
const GROUP_GAP = 20;

function tokenize(text: string): string[] {
  return text.match(/<[^>]+>|\[[A-Z]+\]|\s+|[^\s<[]+|\[|</g) ?? [];
}

interface TokenOp {
  kind: "same" | "trap";
  raw: string;
  clean: string;
}

function diffTokens(raw: string, clean: string): TokenOp[] {
  const a = tokenize(raw);
  const b = tokenize(clean);
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: TokenOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      ops.push({ kind: "same", raw: a[i], clean: b[j] });
      i++;
      j++;
      continue;
    }
    let hr = "";
    let hc = "";
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) break;
      if (j >= m || (i < n && dp[i + 1][j] >= dp[i][j + 1])) {
        hr += a[i];
        i++;
      } else {
        hc += b[j];
        j++;
      }
    }
    ops.push({ kind: "trap", raw: hr, clean: hc });
  }
  // Merge same-kind neighbours.
  const merged: TokenOp[] = [];
  for (const op of ops) {
    const last = merged[merged.length - 1];
    if (last && last.kind === op.kind) {
      last.raw += op.raw;
      last.clean += op.clean;
    } else {
      merged.push({ ...op });
    }
  }
  // Trap hunks separated only by whitespace belong to the same replacement.
  const out: TokenOp[] = [];
  for (const op of merged) {
    const last = out[out.length - 1];
    if (op.kind === "trap" && last && last.kind === "same" && /^\s*$/.test(last.raw) && /^\s*$/.test(last.clean)) {
      const prev = out[out.length - 2];
      if (prev && prev.kind === "trap") {
        prev.raw += last.raw + op.raw;
        prev.clean += last.clean + op.clean;
        out.pop();
        continue;
      }
    }
    out.push(op);
  }
  return out;
}

function rulesForHunk(raw: string, clean: string, applied: AppliedRule[]): string[] {
  const rawTokens = tokenize(raw).filter((t) => t.trim() !== "");
  const cleanTokens = tokenize(clean).filter((t) => t.trim() !== "");
  const whitespaceOnly = rawTokens.length === 0 && cleanTokens.length === 0;
  const ids: string[] = [];
  for (let k = applied.length - 1; k >= 0; k--) {
    const rule = applied[k];
    if (whitespaceOnly) {
      if (rule.ruleId === "collapse-spaces") ids.push(rule.ruleId);
      continue;
    }
    const removed = rawTokens.some((t) => rule.before.includes(t) && !rule.after.includes(t));
    const added = cleanTokens.some((t) => rule.after.includes(t) && !rule.before.includes(t));
    if (removed || added) ids.push(rule.ruleId);
  }
  return [...new Set(ids)];
}

/**
 * Token-level diff between the raw text (sent to TTS) and the shielded text (spoken in the healed clip).
 * Each trap hunk is mapped to the applied rule that changed it, so annotations come from real evidence.
 */
export function buildDiff(raw: string, shielded: string, applied: AppliedRule[] = []): HeroDiff {
  const ops = diffTokens(raw, shielded);
  const parts: DiffPart[] = ops.map((op) => ({
    kind: op.kind,
    raw: op.raw,
    clean: op.clean,
    ruleIds: op.kind === "trap" ? rulesForHunk(op.raw, op.clean, applied) : [],
    annotation: null,
  }));

  const labels: string[] = [];
  let groupFirst: DiffPart | null = null;
  let groupLabels: string[] = [];
  let gapSinceTrap = 0;

  const flush = () => {
    if (groupFirst && groupLabels.length > 0) groupFirst.annotation = groupLabels.join(" · ");
    groupFirst = null;
    groupLabels = [];
  };

  for (const part of parts) {
    if (part.kind === "same") {
      if (groupFirst) gapSinceTrap += part.raw.length;
      continue;
    }
    const partLabels = (part.ruleIds.length > 0 ? part.ruleIds.map(labelForRule) : ["TRAP"]).filter(
      (label, index, all) => all.indexOf(label) === index,
    );
    for (const label of partLabels) if (!labels.includes(label)) labels.push(label);
    if (groupFirst && gapSinceTrap <= GROUP_GAP) {
      for (const label of partLabels) if (!groupLabels.includes(label)) groupLabels.push(label);
    } else {
      flush();
      groupFirst = part;
      groupLabels = [...partLabels];
    }
    gapSinceTrap = 0;
  }
  flush();
  return { parts, labels };
}
