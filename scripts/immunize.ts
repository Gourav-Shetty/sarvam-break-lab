import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SarvamClient } from "../runner/sarvam";
import { healFailure, type ChaosNode, type ChaosRun, type ImmunizedItem } from "../runner/chaos";
import { AUTO_RULES_PATH } from "../runner/shield";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

const latestPath = "out/chaos/latest.json";
if (!existsSync(latestPath)) {
  console.error("No out/chaos/latest.json — run `npm run chaos` first.");
  process.exit(1);
}

const topN = num(process.env.IMMUNIZE_TOP, 5);
const healAttempts = num(process.env.HEAL_ATTEMPTS, 3);
const run = JSON.parse(readFileSync(latestPath, "utf8")) as ChaosRun;
const sorted = [...run.nodes].filter((n) => n.score >= 35).sort((a, b) => b.score - a.score);
const picked: ChaosNode[] = [];
const seenTraps = new Set<string>();
for (const node of sorted) {
  const key = node.trap || node.id;
  if (seenTraps.has(key)) continue;
  seenTraps.add(key);
  picked.push(node);
  if (picked.length >= topN) break;
}

if (picked.length === 0) {
  console.log("No break nodes with score >= 35 — writing an empty immunized set.");
  mkdirSync("out/chaos", { recursive: true });
  writeFileSync("out/chaos/immunized.json", JSON.stringify({ items: [] }, null, 2));
  process.exit(0);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
const items: ImmunizedItem[] = [];

for (const node of picked) {
  console.log(`Healing ${node.id} (score ${node.score}, trap ${node.trap})...`);
  const res = await healFailure(
    client,
    {
      caseId: node.id,
      text: node.text,
      transcript: node.result.transcript,
      findings: node.result.findings,
      language_code: node.language_code,
      speaker: node.speaker,
      before: { score: node.score, result: node.result },
    },
    AUTO_RULES_PATH,
    { outDir: "out", maxAttempts: healAttempts },
  );
  if (res.after && res.shielded && res.chunks && res.applied && res.elapsedMs !== undefined) {
    items.push({
      nodeId: node.id,
      rule: res.rule,
      coveredBy: res.coveredBy,
      shielded: res.shielded,
      chunks: res.chunks,
      applied: res.applied,
      elapsedMs: res.elapsedMs,
      before: res.before,
      after: res.after,
    });
    if (res.rule) {
      console.log(`  healed: ${res.before.score} -> ${res.after.score} with ${res.rule.id} (${res.elapsedMs.toFixed(2)}ms)`);
    } else {
      console.log(`  covered by baseline: ${res.before.score} -> ${res.after.score} (${(res.coveredBy ?? []).join(", ")})`);
    }
  } else {
    console.log(`  skipped: ${res.reason}`);
  }
}

mkdirSync("out/chaos", { recursive: true });
writeFileSync("out/chaos/immunized.json", JSON.stringify({ items }, null, 2));
console.log(`\nWrote out/chaos/immunized.json (${items.length} items)`);
