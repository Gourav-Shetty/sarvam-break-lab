import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { draftScript } from "../runner/showcase";
import { SarvamClient } from "../runner/sarvam";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const brief =
  process.argv.slice(2).join(" ") ||
  "A Hinglish suspense-comedy on a lonely railway platform at midnight: two friends, a shadow, and a birthday surprise. Two voices, six tags.";

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
console.log("Drafting 3 script variants with Sarvam 105B, then asking Sarvam Prism to pick the best...");

const result = await draftScript(client, brief, { variants: 3 });
mkdirSync("out/showcase", { recursive: true });
writeFileSync("out/showcase/draft-script.json", JSON.stringify(result, null, 2));

console.log(`Prism chose ${result.chosen}: "${result.script.title}" (${result.script.lines.length} lines)`);
console.log("Wrote out/showcase/draft-script.json — review it, then copy over data/showcase-script.json to freeze it.");
