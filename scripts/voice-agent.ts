import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  collectVoiceAgentRun,
  ensureSuite,
  runVoiceAgentSuite,
  VOICE_AGENT_CASES,
  VOICE_AGENT_NAME,
  VOICE_AGENT_SUITE_DESCRIPTION,
  VOICE_AGENT_SUITE_NAME,
  VoiceAgentsClient,
  type VoiceAgentRun,
  type VoiceAgentsConfig,
} from "../runner/voice-agent";

/**
 * npm run voice-agent — drive the Sarvam Voice Agents (Samvaad) Tests API for the
 * "ChaosVoice Preflight Line" agent.
 *
 *   npm run voice-agent                 sync the suite, start a run, wait, collect → out/voice-agent/latest.json
 *   npm run voice-agent -- --sync-only  only create/update the suite (no simulations, no credits)
 *   npm run voice-agent -- --run <id>   pull an existing run without starting a new one
 */

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

const apiKey = env("VOICE_AGENTS_API_KEY");
const orgId = env("VOICE_AGENTS_ORG_ID");
const workspaceId = env("VOICE_AGENTS_WORKSPACE_ID");
const appId = env("VOICE_AGENTS_APP_ID");
const versionRaw = env("VOICE_AGENTS_APP_VERSION") || "1";
const appVersion = Number.parseInt(versionRaw, 10);

const missing = [
  ["VOICE_AGENTS_API_KEY", apiKey],
  ["VOICE_AGENTS_ORG_ID", orgId],
  ["VOICE_AGENTS_WORKSPACE_ID", workspaceId],
  ["VOICE_AGENTS_APP_ID", appId],
]
  .filter(([, v]) => !v)
  .map(([k]) => k);
if (missing.length > 0) {
  console.error(`Missing in .env: ${missing.join(", ")} (Voice Agents → Deploy with code / API keys)`);
  process.exit(1);
}
if (!Number.isInteger(appVersion) || appVersion < 1) {
  console.error(`VOICE_AGENTS_APP_VERSION must be a positive integer, got "${versionRaw}"`);
  process.exit(1);
}

const args = process.argv.slice(2);
const syncOnly = args.includes("--sync-only");
const runFlagIndex = args.indexOf("--run");
const existingRunId = runFlagIndex >= 0 ? (args[runFlagIndex + 1] ?? "").trim() : "";
if (runFlagIndex >= 0 && !existingRunId) {
  console.error("--run needs a run id");
  process.exit(1);
}

const cfg: VoiceAgentsConfig = { apiKey, orgId, workspaceId, appId, appVersion };
const client = new VoiceAgentsClient(cfg);
const outFile = "out/voice-agent/latest.json";

function save(run: VoiceAgentRun): void {
  mkdirSync("out/voice-agent", { recursive: true });
  writeFileSync(outFile, JSON.stringify(run, null, 2));
  const t = run.totals;
  console.log(
    `\n${t.passed}/${t.cases} cases passed · behaviours: ${t.behaviorsPassed} passed, ${t.behaviorsFailed} failed, ${t.behaviorsNotGraded} not graded (${t.behaviorsTotal} expected) · run ${run.runId}`,
  );
  for (const c of run.cases) {
    const graded = c.behaviors.filter((b) => b.graded);
    const notGraded = c.behaviors.length - graded.length;
    console.log(`  ${c.passed ? "PASS" : "FAIL"}  ${c.name} (${graded.filter((b) => b.passed).length}/${graded.length} graded${notGraded ? `, ${notGraded} not graded` : ""})`);
    for (const b of c.behaviors) {
      if (!b.graded) console.log(`         – ${b.name} — not graded by the judge`);
      else console.log(`         ${b.passed ? "✓" : "✗"} ${b.name}${b.passed ? "" : ` — ${b.reasoning.slice(0, 140)}`}`);
    }
  }
  console.log(`Wrote ${outFile}`);
}

console.log(`Voice Agents (Samvaad) · agent ${appId} v${appVersion} · cases ${VOICE_AGENT_CASES.length}`);

if (existingRunId) {
  const suites = await client.listSuites();
  const suite = suites.items.find((s) => s.name === VOICE_AGENT_SUITE_NAME);
  if (!suite) {
    console.error(`No suite named "${VOICE_AGENT_SUITE_NAME}" in this workspace yet — run npm run voice-agent -- --sync-only first.`);
    process.exit(1);
  }
  const run = await collectVoiceAgentRun(client, suite.test_suite_id, suite.name, existingRunId);
  save(run);
  process.exit(run.status === "completed" && run.totals.failed === 0 ? 0 : run.status === "completed" ? 0 : 1);
}

const suite = await ensureSuite(client, VOICE_AGENT_CASES, (l) => console.log(l));
if (syncOnly) {
  console.log(
    `Suite ready: ${suite.suiteId} (${suite.created ? "created" : "existing"}${suite.addedCases.length ? `, added ${suite.addedCases.length} case(s)` : ""}${suite.updatedCases.length ? `, updated ${suite.updatedCases.length} case(s)` : ""})`,
  );
  process.exit(0);
}

const run = await runVoiceAgentSuite(client, cfg, suite.suiteId, VOICE_AGENT_SUITE_NAME, { log: (l) => console.log(l) });
save(run);
if (run.status !== "completed") {
  console.error(`Run status: ${run.status}`);
  process.exit(1);
}

// The committed snapshot in web/public/data is refreshed by `npm run export:site`; remind if that has not run.
if (existsSync("web/public/data/voice-agent.json")) {
  const prev = JSON.parse(readFileSync("web/public/data/voice-agent.json", "utf8")) as { runId?: string };
  if (prev.runId !== run.runId) console.log("Next: npm run export:site (publishes the new run to web/public/data/voice-agent.json)");
} else {
  console.log("Next: npm run export:site (publishes web/public/data/voice-agent.json)");
}
console.log(`${VOICE_AGENT_NAME} · ${VOICE_AGENT_SUITE_DESCRIPTION}`);
