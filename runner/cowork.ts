import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Indus Cowork — release-readiness analyst.
 *
 * Cowork is invite-only and dashboard-run (no public API). The human runs the
 * `chaosvoice-release-readiness` skill in Cowork against the evidence pack
 * built here and saves the reply verbatim under cowork/runs/<date>/. This
 * module builds that pack, parses Cowork's reply contract and checks each
 * claim's citations against the pack — a citation check, not a judgement check.
 */

export const COWORK_SKILL_NAME = "chaosvoice-release-readiness";
/** The score target ChaosVoice set for an immunized fix (<= 30). A policy constant, not a recorded field. */
export const COWORK_FIX_TARGET = 30;
export const COWORK_VERDICTS = ["ship", "ship-with-caveats", "hold"] as const;
export type CoworkVerdict = (typeof COWORK_VERDICTS)[number];

/** `stored` is read from the data; `derived` is computed from it; `policy` is a project-set constant. */
export type FactKind = "stored" | "derived" | "policy";

export interface EvidenceFact {
  key: string;
  value: string;
  kind: FactKind;
}

export interface EvidencePack {
  facts: EvidenceFact[];
  markdown: string;
  sha256: string;
}

/** Structural shape of the public data files in web/public/data (the evidence sources). */
export interface CoworkSourceData {
  critic: {
    report: {
      model: string;
      verdict: string;
      summary: string;
      strengths: string[];
      risks: string[];
      fixes: { nodeId: string; verdict: string; reason: string }[];
    };
    run: { total: number; breaks: number; maxScore: number; generations: number };
    baseline?: { pass: number; warn: number; fail: number; total: number };
  };
  chaos: {
    runId: string;
    summary: { total: number; breaks: number; maxScore: number };
    immunized: { nodeId: string; coveredBy?: string[]; before: { score: number }; after: { score: number } }[];
  };
  breakBoard: { summary: { total: number; pass: number; warn: number; fail: number } };
  baseline: { model: string; summary: { total: number; pass: number; warn: number; fail: number } };
  multilingual: { items: { language_code: string; ok: boolean }[] };
  voiceAgent: {
    agent: string;
    appVersion: number;
    runId: string;
    totals: {
      cases: number;
      passed: number;
      failed: number;
      behaviorsTotal: number;
      behaviorsGraded: number;
      behaviorsPassed: number;
      behaviorsFailed: number;
      behaviorsNotGraded: number;
    };
    cases: { name: string; passed: boolean }[];
  };
  shieldRules: { rules: unknown[] };
  shieldAutoRules: { rules: unknown[] };
}

/** Reads the 8 committed public data files that make up the evidence pack. */
export function loadCoworkSourceData(dataDir = join("web", "public", "data")): CoworkSourceData {
  const read = <T>(name: string): T => JSON.parse(readFileSync(join(dataDir, name), "utf8")) as T;
  return {
    critic: read("critic.json"),
    chaos: read("chaos.json"),
    breakBoard: read("break-board.json"),
    baseline: read("baseline.json"),
    multilingual: read("multilingual.json"),
    voiceAgent: read("voice-agent.json"),
    shieldRules: read("shield-rules.json"),
    shieldAutoRules: read("shield-auto-rules.json"),
  };
}

/**
 * sha256 over the facts only (sorted `key=value` lines) — no timestamp, no
 * heading — so the same data always hashes the same.
 */
export function evidenceHash(facts: EvidenceFact[]): string {
  const hash = createHash("sha256");
  const sorted = [...facts].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  for (const f of sorted) hash.update(`${f.key}=${f.value}\n`);
  return hash.digest("hex");
}

/**
 * Builds the evidence pack: tagged `key = value` facts from the public run
 * data plus the Markdown Cowork reads. A fact's value is a number only when
 * the underlying value is numeric — only such facts can back claim figures
 * (see verifyCoworkBrief); number words in claims are not scanned.
 */
export function buildEvidencePack(data: CoworkSourceData, opts: { generatedAt?: string } = {}): EvidencePack {
  const facts: EvidenceFact[] = [];
  const keys = new Set<string>();
  const sections: { heading: string; lines: string[] }[] = [];
  let current: string[] = [];

  const section = (heading: string) => {
    current = [];
    sections.push({ heading, lines: current });
  };
  const add = (key: string, value: string | number | boolean, kind: FactKind) => {
    if (keys.has(key)) throw new Error(`Duplicate evidence key: ${key}`);
    keys.add(key);
    facts.push({ key, value: String(value), kind });
    const encoded = typeof value === "string" ? JSON.stringify(value) : String(value);
    current.push(`- \`${key}\` = ${encoded}  [${kind}]`);
  };

  // ---- critic.json ----
  section("critic.json");
  const rep = data.critic.report;
  add("critic.verdict", rep.verdict, "stored");
  add("critic.model", rep.model, "stored");
  add("critic.summary", rep.summary, "stored");
  add("critic.run.total", data.critic.run.total, "stored");
  add("critic.run.breaks", data.critic.run.breaks, "stored");
  add("critic.run.maxScore", data.critic.run.maxScore, "stored");
  add("critic.run.generations", data.critic.run.generations, "stored");
  if (data.critic.baseline) {
    add("critic.baseline.pass", data.critic.baseline.pass, "stored");
    add("critic.baseline.warn", data.critic.baseline.warn, "stored");
    add("critic.baseline.fail", data.critic.baseline.fail, "stored");
    add("critic.baseline.total", data.critic.baseline.total, "stored");
  }
  add("critic.fixes.count", rep.fixes.length, "derived");
  add("critic.fixes.ship", rep.fixes.filter((f) => f.verdict === "ship").length, "derived");
  add("critic.fixes.revise", rep.fixes.filter((f) => f.verdict === "revise").length, "derived");
  for (const f of rep.fixes) add(`critic.fixes[${f.nodeId}].verdict`, f.verdict, "stored");
  rep.strengths.forEach((s, i) => add(`critic.strengths[${i + 1}]`, s, "stored"));
  rep.risks.forEach((s, i) => add(`critic.risks[${i + 1}]`, s, "stored"));

  // ---- chaos.json ----
  section("chaos.json");
  add("chaos.runId", data.chaos.runId, "stored");
  add("chaos.summary.total", data.chaos.summary.total, "stored");
  add("chaos.summary.breaks", data.chaos.summary.breaks, "stored");
  add("chaos.summary.maxScore", data.chaos.summary.maxScore, "stored");

  // ---- chaos.json · immunized fixes ----
  section("chaos.json · immunized fixes");
  const imm = data.chaos.immunized;
  add("fixes.count", imm.length, "derived");
  add("fixes.target", COWORK_FIX_TARGET, "policy");
  add("fixes.reachedTarget", imm.filter((i) => i.after.score <= COWORK_FIX_TARGET).length, "derived");
  add("fixes.missedTarget", imm.filter((i) => i.after.score > COWORK_FIX_TARGET).length, "derived");
  for (const i of imm) {
    add(`fixes[${i.nodeId}].before`, i.before.score, "stored");
    add(`fixes[${i.nodeId}].after`, i.after.score, "stored");
    add(`fixes[${i.nodeId}].delta`, i.before.score - i.after.score, "derived");
    if (i.coveredBy && i.coveredBy.length > 0) add(`fixes[${i.nodeId}].coveredBy`, i.coveredBy.join(", "), "stored");
  }

  // ---- break-board.json ----
  section("break-board.json");
  add("breakBoard.total", data.breakBoard.summary.total, "stored");
  add("breakBoard.pass", data.breakBoard.summary.pass, "stored");
  add("breakBoard.warn", data.breakBoard.summary.warn, "stored");
  add("breakBoard.fail", data.breakBoard.summary.fail, "stored");

  // ---- baseline.json ----
  section("baseline.json");
  add("baseline.model", data.baseline.model, "stored");
  add("baseline.summary.total", data.baseline.summary.total, "stored");
  add("baseline.summary.pass", data.baseline.summary.pass, "stored");
  add("baseline.summary.warn", data.baseline.summary.warn, "stored");
  add("baseline.summary.fail", data.baseline.summary.fail, "stored");

  // ---- multilingual.json ----
  section("multilingual.json");
  const mlItems = data.multilingual.items;
  const mlOk = mlItems.filter((i) => i.ok === true).length;
  add("multilingual.total", mlItems.length, "derived");
  add("multilingual.ok", mlOk, "derived");
  add("multilingual.failed", mlItems.length - mlOk, "derived");
  for (const it of mlItems) add(`multilingual.items[${it.language_code}].ok`, it.ok, "stored");

  // ---- voice-agent.json ----
  section("voice-agent.json");
  const va = data.voiceAgent;
  add("voiceAgent.agent", va.agent, "stored");
  add("voiceAgent.appVersion", va.appVersion, "stored");
  add("voiceAgent.runId", va.runId, "stored");
  for (const k of [
    "cases",
    "passed",
    "failed",
    "behaviorsTotal",
    "behaviorsGraded",
    "behaviorsPassed",
    "behaviorsFailed",
    "behaviorsNotGraded",
  ] as const) {
    add(`voiceAgent.totals.${k}`, va.totals[k], "stored");
  }
  va.cases.forEach((c, i) => {
    add(`voiceAgent.cases[${i + 1}].name`, c.name, "stored");
    add(`voiceAgent.cases[${i + 1}].passed`, c.passed, "stored");
  });

  // ---- shield rules ----
  section("shield-rules.json + shield-auto-rules.json");
  add("shield.rules.count", data.shieldRules.rules.length, "derived");
  add("shield.autoRules.count", data.shieldAutoRules.rules.length, "derived");

  const generatedAt = opts.generatedAt ?? new Date().toISOString();
  const lines: string[] = [
    "# ChaosVoice release evidence pack",
    "",
    `Snapshot of the committed public run data (\`web/public/data/\`), generated ${generatedAt}. Each fact is \`key\` = value [kind]: \`stored\` is read from the data, \`derived\` is computed from it, \`policy\` is a project-set constant. Cite facts by key.`,
    "",
  ];
  for (const s of sections) {
    lines.push(`## ${s.heading}`, "", ...s.lines, "");
  }
  lines.push("The pack is evidence, not a verdict: the verdict, risks, next actions and gaps are yours to write.", "");
  const markdown = lines.join("\n");
  return { facts, markdown, sha256: evidenceHash(facts) };
}

/**
 * Parses the `- `key` = value  [kind]` lines of an evidence pack back into
 * facts — the fact registry the citation verifier checks against.
 */
export function parseEvidenceFacts(markdown: string): EvidenceFact[] {
  const facts: EvidenceFact[] = [];
  const lineRe = /^- `([^`]+)` = (.*) {2}\[(stored|derived|policy)\]$/;
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    const m = lineRe.exec(line);
    if (!m) continue;
    const [, key, encoded, kind] = m;
    let value = encoded;
    try {
      const parsed: unknown = JSON.parse(encoded);
      if (typeof parsed === "string" || typeof parsed === "number" || typeof parsed === "boolean") value = String(parsed);
    } catch {
      // not JSON — keep the raw text
    }
    facts.push({ key, value, kind: kind as FactKind });
  }
  return facts;
}

// ---- Cowork's reply contract ----

export interface CoworkBriefClaim {
  claim: string;
  facts: string[];
}

export interface ParsedCoworkBrief {
  verdict: CoworkVerdict;
  headline: string;
  claims: CoworkBriefClaim[];
  risks: string[];
  nextActions: string[];
  gaps: string[];
  /** Text before the contract block (derived for display only). */
  prose: string;
  /** The whole reply, verbatim. */
  rawBrief: string;
}

export type CitationStatus = "backed" | "mismatch" | "uncited";

export interface CoworkClaimCheck extends CoworkBriefClaim {
  /** Digit tokens found in the claim text, canonicalized (`1,50,000` → `150000`, `30.0` → `30`). */
  figures: string[];
  unknownFacts: string[];
  unbackedFigures: string[];
  /**
   * `backed` = every cited key exists and every digit in the claim is backed by a cited numeric fact;
   * `mismatch` = an unknown key or an unbacked figure; `uncited` = no facts cited.
   * This is a citation check, not a judgement check; number words are not scanned.
   */
  status: CitationStatus;
}

export interface CoworkChecks {
  claims: number;
  backed: number;
  mismatch: number;
  uncited: number;
  figures: number;
  figuresBacked: number;
}

export interface CoworkVerifyResult {
  claims: CoworkClaimCheck[];
  checks: CoworkChecks;
}

const JSON_FENCE = /```json[ \t]*\r?\n([\s\S]*?)```/gi;

/**
 * Parses Cowork's reply: prose followed by a fenced ```json block with
 * `verdict`, `headline`, `claims[]`, `risks[]`, `nextActions[]`, `gaps[]`.
 * Picks the LAST fenced json block that has a string `verdict` and an array
 * `claims` (Cowork replies may quote an example block first). Throws when the
 * contract is broken — never patch a reply by hand; re-run Cowork instead.
 */
export function parseCoworkBrief(markdown: string): ParsedCoworkBrief {
  let chosen: { obj: Record<string, unknown>; start: number } | null = null;
  let lastParseError: string | null = null;
  JSON_FENCE.lastIndex = 0;
  for (let m = JSON_FENCE.exec(markdown); m; m = JSON_FENCE.exec(markdown)) {
    try {
      const parsed: unknown = JSON.parse(m[1]);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.verdict === "string" && Array.isArray(obj.claims)) chosen = { obj, start: m.index };
      }
    } catch (e) {
      lastParseError = e instanceof Error ? e.message : String(e);
    }
  }
  if (!chosen) {
    throw new Error(
      "Cowork brief: no fenced json block with verdict and claims" + (lastParseError ? ` (last parse error: ${lastParseError})` : ""),
    );
  }
  const o = chosen.obj;
  const verdict = typeof o.verdict === "string" ? o.verdict.trim() : "";
  if (!(COWORK_VERDICTS as readonly string[]).includes(verdict)) {
    throw new Error(`Cowork brief: verdict must be one of ${COWORK_VERDICTS.join(", ")} (got "${String(o.verdict)}")`);
  }
  const headline = typeof o.headline === "string" ? o.headline.trim() : "";
  if (!headline) throw new Error("Cowork brief: headline must be a non-empty string");
  if (!Array.isArray(o.claims) || o.claims.length === 0) throw new Error("Cowork brief: claims must be a non-empty array");
  const claims: CoworkBriefClaim[] = o.claims.map((raw, i) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`Cowork brief: claim ${i + 1} must be an object with claim and facts`);
    }
    const c = raw as Record<string, unknown>;
    const claim = typeof c.claim === "string" ? c.claim.trim() : "";
    if (!claim) throw new Error(`Cowork brief: claim ${i + 1} needs a non-empty claim string`);
    // An empty facts array is allowed here on purpose: the verifier marks it `uncited`.
    if (!Array.isArray(c.facts) || c.facts.some((f) => typeof f !== "string" || f.trim() === "")) {
      throw new Error(`Cowork brief: claim ${i + 1} facts must be an array of non-empty fact-key strings`);
    }
    return { claim, facts: (c.facts as string[]).map((f) => f.trim()) };
  });
  const list = (key: "risks" | "nextActions" | "gaps"): string[] => {
    const v = o[key];
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw new Error(`Cowork brief: ${key} must be an array of strings`);
    return v as string[];
  };
  return {
    verdict: verdict as CoworkVerdict,
    headline,
    claims,
    risks: list("risks"),
    nextActions: list("nextActions"),
    gaps: list("gaps"),
    prose: markdown.slice(0, chosen.start).trim(),
    rawBrief: markdown.trimEnd(),
  };
}

function canonicalFigure(raw: string): string {
  return String(Number(raw.replace(/,/g, "")));
}

/**
 * Number tokens in a claim that count as figures. Identifier tokens that merely
 * contain digits — bracketed fact keys (`fixes[mut-g2-27].after`), case/rule ids
 * and model names (`mut-g2-27`, `gpt-4o`), ISO dates (`2026-12-27`) — are
 * names, not claimed quantities, so they are stripped before scanning. Plain
 * numbers, grouped and decimal figures, and hyphenated quantities such as
 * `10-language` are still scanned.
 */
function extractFigures(text: string): string[] {
  const prose = text
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\b[A-Za-z][A-Za-z0-9]*(?:[-_.][A-Za-z0-9]+)+\b/g, " ")
    .replace(/\b[A-Za-z]+\d+[A-Za-z0-9]*\b/g, " ")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");
  const tokens = prose.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  return tokens.map(canonicalFigure);
}

/** Only facts whose value is a number can back a claim figure — never free text such as summaries or ids. */
function isNumericFact(fact: EvidenceFact): boolean {
  return /^-?\d+(\.\d+)?$/.test(fact.value.trim());
}

function numericValue(fact: EvidenceFact): string {
  return String(Number(fact.value.trim()));
}

/**
 * Checks every claim's citations against the evidence pack it was given:
 * cited keys must exist, and every number token in the claim must appear in a
 * cited numeric fact. Status precedence: uncited (no facts) → mismatch →
 * backed. Number words ("three", "five") and digits inside identifier names
 * ("mut-g2-27") are not scanned; the prose is not fact-checked.
 */
export function verifyCoworkBrief(parsed: { claims: CoworkBriefClaim[] }, evidenceMarkdown: string): CoworkVerifyResult {
  const registry = new Map(parseEvidenceFacts(evidenceMarkdown).map((f) => [f.key, f]));
  const claims: CoworkClaimCheck[] = parsed.claims.map((raw) => {
    const facts = raw.facts.map((f) => f.trim());
    const unknownFacts = facts.filter((k) => !registry.has(k));
    const figures = extractFigures(raw.claim);
    const backed = new Set<string>();
    for (const key of facts) {
      const fact = registry.get(key);
      if (fact && isNumericFact(fact)) backed.add(numericValue(fact));
    }
    const unbackedFigures = figures.filter((f) => !backed.has(f));
    const status: CitationStatus =
      facts.length === 0 ? "uncited" : unknownFacts.length > 0 || unbackedFigures.length > 0 ? "mismatch" : "backed";
    return { claim: raw.claim, facts, figures, unknownFacts, unbackedFigures, status };
  });
  const checks: CoworkChecks = {
    claims: claims.length,
    backed: claims.filter((c) => c.status === "backed").length,
    mismatch: claims.filter((c) => c.status === "mismatch").length,
    uncited: claims.filter((c) => c.status === "uncited").length,
    figures: claims.reduce((n, c) => n + c.figures.length, 0),
    figuresBacked: claims.reduce((n, c) => n + c.figures.length - c.unbackedFigures.length, 0),
  };
  return { claims, checks };
}

// ---- A saved Cowork run (cowork/runs/<date>/) ----

export interface CoworkRunMeta {
  skill: string;
  agent: string;
  task: string;
  runAt: string;
  evidenceSha256: string;
}

export interface CoworkRun {
  skill: string;
  agent: string;
  task: string;
  runAt: string;
  verdict: CoworkVerdict;
  headline: string;
  claims: CoworkClaimCheck[];
  risks: string[];
  nextActions: string[];
  gaps: string[];
  checks: CoworkChecks;
  evidenceSha256: string;
  stale: boolean;
  rawBrief: string;
  note: string;
}

/**
 * Builds the publishable record of one Cowork run from the three files the
 * human saved (meta.json, evidence.md, brief.md). The evidence pack must hash
 * to `meta.evidenceSha256` (a hand-edited or drifted pack is refused); if the
 * current pack differs from the run's snapshot the run is marked `stale`.
 */
export function buildCoworkRun(input: {
  meta: CoworkRunMeta;
  evidenceMarkdown: string;
  briefMarkdown: string;
  currentEvidenceSha256: string;
}): CoworkRun {
  const { meta, evidenceMarkdown, briefMarkdown, currentEvidenceSha256 } = input;
  for (const key of ["skill", "agent", "task"] as const) {
    if (typeof meta[key] !== "string" || meta[key].trim() === "") throw new Error(`meta.json: ${key} must be a non-empty string`);
  }
  if (typeof meta.runAt !== "string" || Number.isNaN(Date.parse(meta.runAt))) {
    throw new Error(`meta.json: runAt must be an ISO timestamp (got "${String(meta.runAt)}")`);
  }
  if (typeof meta.evidenceSha256 !== "string" || !/^[0-9a-f]{64}$/i.test(meta.evidenceSha256.trim())) {
    throw new Error("meta.json: evidenceSha256 must be a 64-character sha256 hex string");
  }
  const facts = parseEvidenceFacts(evidenceMarkdown);
  if (facts.length === 0) throw new Error("evidence.md has no facts");
  const actual = evidenceHash(facts);
  if (actual !== meta.evidenceSha256.trim().toLowerCase()) {
    throw new Error(`evidence.md hash (${actual}) does not match meta.json evidenceSha256 (${meta.evidenceSha256})`);
  }
  const parsed = parseCoworkBrief(briefMarkdown);
  const { claims, checks } = verifyCoworkBrief(parsed, evidenceMarkdown);
  const stale = actual !== currentEvidenceSha256;
  const note = `Indus Cowork is invite-only and runs in the dashboard: the skill (${meta.skill}), the evidence pack (${facts.length} facts) and Cowork's reply are committed verbatim under cowork/runs/, and npm run cowork re-checks every citation against the cited facts. The verdict, risks, next actions and gaps are Cowork's judgement on that snapshot, not the citation check's.`;
  return {
    skill: meta.skill,
    agent: meta.agent,
    task: meta.task,
    runAt: meta.runAt,
    verdict: parsed.verdict,
    headline: parsed.headline,
    claims,
    risks: parsed.risks,
    nextActions: parsed.nextActions,
    gaps: parsed.gaps,
    checks,
    evidenceSha256: actual,
    stale,
    rawBrief: parsed.rawBrief,
    note,
  };
}
