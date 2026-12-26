import "dotenv/config";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { scanSecrets, type Secrets } from "../runner/scrub";

const modelId = process.env.TTS_MODEL?.trim() ?? "";
const previewHost = process.env.PREVIEW_HOST?.trim() ?? "";
const apiKey = process.env.SARVAM_API_KEY?.trim();
const voiceAgentsApiKey = process.env.VOICE_AGENTS_API_KEY?.trim();

if (!modelId) {
  console.error("TTS_MODEL is not set in .env — cannot scan for the model id.");
  process.exit(1);
}

const secrets: Secrets = { modelId, previewHost, apiKey, voiceAgentsApiKey };
const hits: string[] = [];

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  .split("\0")
  .filter(Boolean);

for (const file of files) {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  if (text.includes("\0")) continue;
  const found = scanSecrets(text, secrets);
  if (found.length > 0) hits.push(`${file}: ${found.join(", ")}`);
}

const history = execFileSync("git", ["log", "-p", "--all"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const historyHits = scanSecrets(history, secrets);
if (historyHits.length > 0) hits.push(`git history: ${historyHits.join(", ")}`);

if (hits.length > 0) {
  console.error("SECRET CHECK FAILED:\n" + hits.join("\n"));
  process.exit(1);
}

console.log(`clean — scanned ${files.length} tracked files and full git history${previewHost ? "" : " (PREVIEW_HOST not set; preview host not scanned)"}`);
