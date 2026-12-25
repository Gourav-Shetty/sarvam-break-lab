import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { runMultilingual } from "../runner/multilingual";
import { SarvamClient } from "../runner/sarvam";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
console.log("Multilingual expansion: Mayura translate -> shield -> TTS -> Saaras, 10 Indian languages");

const result = await runMultilingual(client, { outDir: "out" });
mkdirSync("out/multilingual", { recursive: true });
writeFileSync("out/multilingual/latest.json", JSON.stringify(result, null, 2));

for (const it of result.items) {
  console.log(`${it.ok ? "OK  " : "FAIL"} ${it.language_code} ${it.language} — ${it.latencyMs}ms — ${it.translated.slice(0, 50)}`);
}
console.log(`\nWrote out/multilingual/latest.json (${result.items.filter((i) => i.ok).length}/${result.items.length} ok)`);
