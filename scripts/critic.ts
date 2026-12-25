import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { critiqueRun, CRITIC_MODEL } from "../runner/critic";
import type { CriticInput } from "../runner/critic";
import type { ChaosRun, ImmunizedItem } from "../runner/chaos";
import { SarvamClient } from "../runner/sarvam";
import type { RunResult } from "../runner/types";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

interface ChaosPublic {
  summary: { total: number; breaks: number; maxScore: number; byGeneration: { generation: number }[] };
  nodes: { id: string; trap: string; score: number; triage?: { category?: string }; result: { transcript?: string } }[];
  immunized: {
    nodeId: string;
    rule: string | null;
    coveredBy?: string[];
    applied: { ruleId: string }[];
    before: { score: number; result: { transcript?: string } };
    after: { score: number; result: { transcript?: string } };
  }[];
}

function buildInput(): CriticInput {
  // Prefer the fresh run in out/ (CI runs the critic before export:site); fall back to the committed public data.
  const freshChaos = "out/chaos/latest.json";
  const freshImm = "out/chaos/immunized.json";
  const freshBaseline = "out/baseline/run.json";
  if (existsSync(freshChaos)) {
    const run = JSON.parse(readFileSync(freshChaos, "utf8")) as ChaosRun;
    const imm = existsSync(freshImm) ? (JSON.parse(readFileSync(freshImm, "utf8")) as { items: ImmunizedItem[] }).items : [];
    const baseline = existsSync(freshBaseline) ? (JSON.parse(readFileSync(freshBaseline, "utf8")) as RunResult).summary : undefined;
    const nodeById = new Map(run.nodes.map((n) => [n.id, n]));
    return {
      run: { total: run.summary.total, breaks: run.summary.breaks, maxScore: run.summary.maxScore, generations: run.summary.byGeneration.length },
      baseline: baseline ? { pass: baseline.pass, warn: baseline.warn, fail: baseline.fail, total: baseline.total } : undefined,
      immunized: imm.map((i) => {
        const node = nodeById.get(i.nodeId);
        return {
          nodeId: i.nodeId,
          trap: node?.trap ?? i.nodeId,
          beforeScore: i.before.score,
          afterScore: i.after.score,
          rule: i.rule ? i.rule.id : null,
          coveredBy: i.coveredBy ?? i.applied.map((a) => a.ruleId),
          beforeTranscript: i.before.result.transcript,
          afterTranscript: i.after.result.transcript,
        };
      }),
      topBreaks: run.nodes
        .filter((n) => n.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map((n) => ({ id: n.id, trap: n.trap, score: n.score, category: n.triage?.category })),
    };
  }

  const chaos = JSON.parse(readFileSync("web/public/data/chaos.json", "utf8")) as ChaosPublic;
  const baselinePath = "web/public/data/baseline.json";
  const baseline = existsSync(baselinePath)
    ? (JSON.parse(readFileSync(baselinePath, "utf8")) as { summary: { pass: number; warn: number; fail: number; total: number } }).summary
    : undefined;
  const nodeById = new Map(chaos.nodes.map((n) => [n.id, n]));
  return {
    run: {
      total: chaos.summary.total,
      breaks: chaos.summary.breaks,
      maxScore: chaos.summary.maxScore,
      generations: chaos.summary.byGeneration.length,
    },
    baseline: baseline ? { pass: baseline.pass, warn: baseline.warn, fail: baseline.fail, total: baseline.total } : undefined,
    immunized: chaos.immunized.map((i) => {
      const node = nodeById.get(i.nodeId);
      return {
        nodeId: i.nodeId,
        trap: node?.trap ?? i.nodeId,
        beforeScore: i.before.score,
        afterScore: i.after.score,
        rule: i.rule,
        coveredBy: i.coveredBy ?? i.applied.map((a) => a.ruleId),
        beforeTranscript: i.before.result.transcript,
        afterTranscript: i.after.result.transcript,
      };
    }),
    topBreaks: chaos.nodes
      .filter((n) => n.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((n) => ({ id: n.id, trap: n.trap, score: n.score, category: n.triage?.category })),
  };
}

const input = buildInput();
const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
console.log(`Token Factory critic (${CRITIC_MODEL}): reviewing ${input.immunized.length} fixes and ${input.topBreaks.length} top breaks`);
const report = await critiqueRun(client, input);
if (!report) {
  console.error("Critic failed to return a valid report");
  process.exit(1);
}
mkdirSync("out/critic", { recursive: true });
writeFileSync("out/critic/latest.json", JSON.stringify({ input, report }, null, 2));
console.log(`Verdict: ${report.verdict} (${report.latencyMs}ms)`);
console.log(report.summary);
for (const f of report.fixes) console.log(`  ${f.nodeId}: ${f.verdict} — ${f.reason}`);
console.log("Wrote out/critic/latest.json");
