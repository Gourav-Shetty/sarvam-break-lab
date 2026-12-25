import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { SarvamClient } from "../runner/sarvam";
import { runSuite } from "../runner/run";
import { SUITE } from "../runner/suite";

const apiKey = process.env.SARVAM_API_KEY?.trim();
if (!apiKey) {
  console.error("Missing SARVAM_API_KEY in .env");
  process.exit(1);
}

// Public baseline model: Bulbul v4 Flash. The early-access model is never named here.
const BASELINE_MODEL = "bulbul:v4-flash";
const baselineSuite = SUITE.map((c) =>
  c.id === "voices-flash-only" ? { ...c, expect: { status: 200 }, notes: "Flash-only voice is expected to work on the public Flash baseline." } : c,
);

const client = new SarvamClient({ apiKey, ttsModel: BASELINE_MODEL, outDir: "out/baseline" });
console.log(`Baseline run: ${baselineSuite.length} cases against the public ${BASELINE_MODEL} model`);

const run = await runSuite(client, {
  suite: baselineSuite,
  outDir: "out/baseline",
  concurrency: 3,
  onProgress: (done, total, r) => {
    if (done % 10 === 0 || done === total) console.log(`[${done}/${total}] ${r.caseId} ${r.verdict}`);
  },
});

mkdirSync("out/baseline", { recursive: true });
writeFileSync("out/baseline/run.json", JSON.stringify(run, null, 2));

const s = run.summary;
console.log(`\nBaseline summary: ${s.pass} PASS / ${s.warn} WARN / ${s.fail} FAIL of ${s.total}`);
for (const [dim, d] of Object.entries(s.byDimension)) {
  console.log(`  ${dim.padEnd(14)} pass ${d.pass} warn ${d.warn} fail ${d.fail} (total ${d.total})`);
}
console.log(`Latency: p50 ${s.latency.p50}ms p95 ${s.latency.p95}ms max ${s.latency.max}ms`);
console.log("Wrote out/baseline/run.json");
