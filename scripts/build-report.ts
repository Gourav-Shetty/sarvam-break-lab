import "dotenv/config";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildFeedbackReport } from "../runner/report";
import type { RunResult } from "../runner/types";

const runsDir = "out/runs";
const files = readdirSync(runsDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ f, m: statSync(join(runsDir, f)).mtimeMs }))
  .sort((a, b) => b.m - a.m);

if (files.length === 0) {
  console.error("No runs found in out/runs — run `npm run run:suite` first.");
  process.exit(1);
}

const run = JSON.parse(readFileSync(join(runsDir, files[0].f), "utf8")) as RunResult;
const meta = {
  name: process.env.REPORT_NAME,
  email: process.env.REPORT_EMAIL,
  team: process.env.REPORT_TEAM,
  project: process.env.REPORT_PROJECT ?? "Sarvam Break Lab",
  repoUrl: process.env.REPORT_REPO,
};

const { markdown, json } = buildFeedbackReport(run, meta);
mkdirSync("out", { recursive: true });
writeFileSync("out/feedback-report.md", markdown);
writeFileSync("out/feedback-report.json", JSON.stringify(json, null, 2));
console.log(`wrote out/feedback-report.md and out/feedback-report.json from ${files[0].f}`);
