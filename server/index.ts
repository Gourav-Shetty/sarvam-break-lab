import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app";
import { SarvamClient } from "../runner/sarvam";
import { buildShowcase, validateScript, type ShowcaseScript } from "../runner/showcase";
import { healFailure, type ChaosRun, type ImmunizedItem } from "../runner/chaos";
import { AUTO_RULES_PATH } from "../runner/shield";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
const port = Number(process.env.PORT ?? 8787);

if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });

const showcaseImpl = async () => {
  const script = JSON.parse(readFileSync("data/showcase-script.json", "utf8")) as ShowcaseScript;
  const problems = validateScript(script);
  if (problems.length > 0) throw new Error("invalid showcase script: " + problems.join("; "));
  const result = await buildShowcase(client, script, { takes: 2, outDir: "out" });
  mkdirSync("out/showcase", { recursive: true });
  writeFileSync("out/showcase/showcase.json", JSON.stringify(result, null, 2));
  return result;
};

const immunizeImpl = async (caseId: string): Promise<ImmunizedItem> => {
  const latestPath = join("out", "chaos", "latest.json");
  if (!existsSync(latestPath)) throw new Error("no chaos run found — run npm run chaos first");
  const run = JSON.parse(readFileSync(latestPath, "utf8")) as ChaosRun;
  const node = run.nodes.find((n) => n.id === caseId);
  if (!node) throw new Error(`node not found: ${caseId}`);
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
    { outDir: "out" },
  );
  if (!res.rule || !res.after || !res.shielded || !res.chunks || !res.applied || res.elapsedMs === undefined) {
    throw new Error(res.reason ?? "healer could not find a safe rule");
  }
  return {
    nodeId: node.id,
    rule: res.rule,
    shielded: res.shielded,
    chunks: res.chunks,
    applied: res.applied,
    elapsedMs: res.elapsedMs,
    before: res.before,
    after: res.after,
  };
};

const app = createApp({
  client,
  outDir: "out",
  health: { keyConfigured: true, modelConfigured: true },
  showcaseImpl,
  immunizeImpl,
});

app.listen(port, () => {
  console.log(`ChaosVoice server on http://localhost:${port}/sarvam-break-lab/`);
});
