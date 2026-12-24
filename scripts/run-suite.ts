import "dotenv/config";
import { SarvamClient } from "../runner/sarvam";
import { runSuite } from "../runner/run";
import { SUITE } from "../runner/suite";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();

if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
console.log(`Running ${SUITE.length} cases against the early-access TTS model...`);

const run = await runSuite(client, {
  concurrency: 2,
  outDir: "out",
  onProgress: (done, total, r) => {
    const rules = r.findings.map((f) => f.rule).join(",");
    console.log(`[${done}/${total}] ${r.caseId} ${r.verdict}${rules ? ` — ${rules}` : ""}`);
  },
});

const s = run.summary;
console.log(`\nSummary: ${s.pass} PASS / ${s.warn} WARN / ${s.fail} FAIL of ${s.total}`);
for (const [dim, d] of Object.entries(s.byDimension)) {
  console.log(`  ${dim.padEnd(14)} pass ${d.pass}  warn ${d.warn}  fail ${d.fail}  (total ${d.total})`);
}
console.log(`Latency: p50 ${s.latency.p50}ms  p95 ${s.latency.p95}ms  max ${s.latency.max}ms`);
console.log(`Run saved: out/runs/${run.runId}.json`);
