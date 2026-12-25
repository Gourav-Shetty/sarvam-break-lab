import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DICTATE_CASES, runDictateDifferential } from "../runner/dictate";
import { SarvamClient } from "../runner/sarvam";
import { SUITE } from "../runner/suite";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });

// Prefer the same clips as the public Break Board so the audio is already on the site.
const board = JSON.parse(readFileSync("web/public/data/break-board.json", "utf8")) as { runId?: string };
let audioDir = board.runId ? `out/audio/${board.runId}` : "out/audio";
const haveAll = DICTATE_CASES.every((c) => existsSync(`${audioDir}/${c.id}.wav`));

if (!haveAll) {
  // Fresh CI runner: synthesize the five clips with the same text and voices as the suite.
  audioDir = "out/dictate/clips";
  mkdirSync(audioDir, { recursive: true });
  console.log(`Break Board audio not found — synthesizing ${DICTATE_CASES.length} clips into ${audioDir}`);
  for (const c of DICTATE_CASES) {
    const dest = `${audioDir}/${c.id}.wav`;
    if (existsSync(dest)) continue;
    const suiteCase = SUITE.find((s) => s.id === c.id);
    if (!suiteCase) {
      console.error(`No suite case for ${c.id}`);
      process.exit(1);
    }
    const tts = await client.tts({ text: suiteCase.text, language_code: suiteCase.language_code, speaker: suiteCase.speaker } as never);
    if (!tts.ok || !tts.audio) {
      console.error(`TTS failed for ${c.id}: ${tts.error ?? tts.status}`);
      process.exit(1);
    }
    writeFileSync(dest, tts.audio);
  }
}

console.log(`Dictate differential: Saaras v4 vs Dictate on clips from ${audioDir}`);
const items = await runDictateDifferential(client, { audioDir, outDir: "out" });

mkdirSync("out/dictate", { recursive: true });
writeFileSync("out/dictate/latest.json", JSON.stringify({ audioDir, items }, null, 2));
for (const it of items) {
  console.log(`${it.ok ? "OK  " : "FAIL"} ${it.id.padEnd(18)} changed=${it.changed ? it.change ?? "yes" : "no"} — ${it.latencyMs}ms`);
}
console.log(`Wrote out/dictate/latest.json (${items.filter((i) => i.ok).length}/${items.length} ok)`);
