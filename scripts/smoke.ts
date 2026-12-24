import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { SarvamAIClient } from "sarvamai";

type TtsRequest = Parameters<SarvamAIClient["textToSpeech"]["convert"]>[0];

const apiKey = process.env.SARVAM_API_KEY?.trim();
const model = process.env.TTS_MODEL?.trim();

if (!apiKey) {
  console.error("Missing SARVAM_API_KEY in .env — paste your Indus key and re-run.");
  process.exit(1);
}
if (!model) {
  console.error("Missing TTS_MODEL in .env.");
  process.exit(1);
}

const client = new SarvamAIClient({
  apiSubscriptionKey: apiKey,
  timeoutInSeconds: 90,
});

const text = "<happy>You came back! [LAUGH] I knew you would.";
const started = Date.now();

try {
  const response = await client.textToSpeech.convert({
    text,
    language_code: "en-IN",
    model: model as TtsRequest["model"],
    speaker: "aparna_en_companion",
  });

  mkdirSync("out", { recursive: true });
  writeFileSync("out/smoke.wav", Buffer.from(response.audios[0], "base64"));

  console.log("OK — audio saved to out/smoke.wav");
  console.log(`latency: ${((Date.now() - started) / 1000).toFixed(1)}s`);
  console.log(`request_id: ${response.request_id ?? "(none)"}`);
  console.log(`warnings: ${JSON.stringify(response.warnings ?? [])}`);
} catch (error: unknown) {
  const e = error as { statusCode?: number; status?: number; message?: string };
  const status = e.statusCode ?? e.status;
  console.error(`FAILED${status ? ` (HTTP ${status})` : ""}: ${e.message ?? String(error)}`);
  if (status === 422) console.error("→ 422 means early access is not enabled on this account yet.");
  if (status === 403) console.error("→ 403 means the API key is missing or wrong.");
  process.exit(1);
}
