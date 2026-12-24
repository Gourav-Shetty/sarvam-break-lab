import "dotenv/config";
import { createApp } from "./app";
import { SarvamClient } from "../runner/sarvam";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
const port = Number(process.env.PORT ?? 8787);

if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
const app = createApp({
  client,
  outDir: "out",
  health: { keyConfigured: true, modelConfigured: true },
});

app.listen(port, () => {
  console.log(`Break Lab server on http://localhost:${port}`);
});
