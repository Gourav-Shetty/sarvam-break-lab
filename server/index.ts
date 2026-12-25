import "dotenv/config";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app";
import { createImmunizeImpl } from "./immunize";
import { SarvamClient } from "../runner/sarvam";
import { buildShowcase, validateScript, type ShowcaseScript } from "../runner/showcase";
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

const immunizeImpl = createImmunizeImpl({
  client,
  outDir: "out",
  publicDataDir: join("web", "public", "data"),
  autoRulesPath: AUTO_RULES_PATH,
});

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
