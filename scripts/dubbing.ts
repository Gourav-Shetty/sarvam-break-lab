import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { computeMetrics, parseWav } from "../runner/audio";
import { runDubbing } from "../runner/dubbing";
import { SarvamClient } from "../runner/sarvam";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const sourcePath = "assets/dubbing/source.wav";
if (!existsSync(sourcePath)) {
  console.error(`Missing ${sourcePath}`);
  process.exit(1);
}

const media = readFileSync(sourcePath);
let durationSec = 0;
try {
  durationSec = computeMetrics(parseWav(media)).durationSec;
} catch {
  durationSec = 0;
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
const stt = await client.stt(media, "source.wav");
console.log(`Source: ${sourcePath} (${durationSec.toFixed(1)}s) — “${(stt.transcript ?? "").slice(0, 90)}…”`);

const targetLangs = (process.env.DUB_TARGETS?.split(",").map((s) => s.trim()).filter(Boolean) ?? ["hi-IN", "ta-IN"]);
console.log(`Content Studio dubbing: en-IN → ${targetLangs.join(", ")} (audio + srt)`);

const result = await runDubbing(client, {
  media,
  mediaPath: sourcePath,
  srcLang: "en-IN",
  targetLangs,
  outDir: "out/dubbing",
  exportOptions: ["audio", "srt"],
  jobName: "chaosvoice-intro",
  onProgress: (msg) => console.log(`  ${msg}`),
});

const out = {
  source: { file: sourcePath, durationSec, transcript: stt.transcript ?? "" },
  languages: result.languages,
  elapsedMs: result.elapsedMs,
  ok: result.ok,
  error: result.error,
};
mkdirSync("out/dubbing", { recursive: true });
writeFileSync("out/dubbing/latest.json", JSON.stringify(out, null, 2));
for (const l of result.languages) {
  console.log(`${l.status === "completed" ? "OK  " : "FAIL"} ${l.language_code} ${l.language} — ${l.audioFile ?? l.error ?? "no audio"}`);
}
console.log(`Wrote out/dubbing/latest.json (${result.ok ? "ok" : result.error ?? "failed"}, ${(result.elapsedMs / 1000).toFixed(0)}s)`);
if (!result.ok) process.exit(1);
