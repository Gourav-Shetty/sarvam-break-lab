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
