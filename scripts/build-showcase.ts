import "dotenv/config";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildShowcase, validateScript, type ShowcaseScript } from "../runner/showcase";
import { SarvamClient } from "../runner/sarvam";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const script = JSON.parse(readFileSync("data/showcase-script.json", "utf8")) as ShowcaseScript;
const problems = validateScript(script);
if (problems.length > 0) {
  console.error("Invalid showcase script:\n" + problems.join("\n"));
  process.exit(1);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
console.log(`Building "${script.title}" — ${script.lines.length} lines, 2 takes each...`);

const result = await buildShowcase(client, script, { takes: 2, outDir: "out" });
mkdirSync("out/showcase", { recursive: true });
writeFileSync("out/showcase/showcase.json", JSON.stringify(result, null, 2));

for (const l of result.lines) {
  console.log(`${l.line.id} ${l.line.speaker} — take ${l.chosenTake + 1} (${l.reason})`);
}
console.log(`\nAudio: out/${result.audioFile} (${result.durationSec.toFixed(1)}s)`);
console.log("Metadata: out/showcase/showcase.json");
