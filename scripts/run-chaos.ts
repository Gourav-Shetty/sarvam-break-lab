import "dotenv/config";
import { rmSync, writeFileSync } from "node:fs";
import { SarvamClient } from "../runner/sarvam";
import { runChaos } from "../runner/chaos";
import { AUTO_RULES_PATH } from "../runner/shield";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

if (process.env.CHAOS_RESET_RULES !== "false") {
  writeFileSync(AUTO_RULES_PATH, JSON.stringify({ version: 1, rules: [] }, null, 2) + "\n");
  console.log("Reset data/shield-auto-rules.json — fresh auto rules for this run");
}
rmSync("out/chaos/immunized.json", { force: true });

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
console.log("ChaosVoice fuzzer: 8 seeds -> gen 1 (all seeds) -> gen 2 (top 3) -> gen 3 (top 3)");

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

const run = await runChaos(client, {
  outDir: "out",
  generations: num(process.env.CHAOS_GENERATIONS, 3),
  children: num(process.env.CHAOS_CHILDREN, 3),
  topK: num(process.env.CHAOS_TOPK, 3),
  onProgress: (m) => console.log(m),
});

console.log(`\nNodes: ${run.summary.total} · breaks (score >= 35): ${run.summary.breaks} · max score: ${run.summary.maxScore}`);
for (const g of run.summary.byGeneration) console.log(`  gen ${g.generation}: ${g.count} nodes, max score ${g.maxScore}`);
const top = [...run.nodes].sort((a, b) => b.score - a.score).slice(0, 6);
console.log("\nTop nodes:");
for (const n of top) console.log(`  [${n.score}] ${n.id} (gen ${n.generation}, ${n.trap}) — ${n.result.verdict}`);
console.log("\nWrote out/chaos/latest.json");
