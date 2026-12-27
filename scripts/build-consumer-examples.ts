import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SarvamClient } from "../runner/sarvam";
import { loadAllRules, shield } from "../runner/shield";
import { plainFixes } from "../runner/plain-fixes";
import { concatProxyAudio } from "../server/audio-concat";
import { findLanguage } from "../server/read";
import type { TtsRequest } from "../runner/types";

interface ExampleSpec {
  id: string;
  mode: "everyday" | "story" | "study" | "dev";
  title: string;
  language: string;
  text: string;
}

const EXAMPLES: ExampleSpec[] = [
  {
    id: "everyday-whatsapp",
    mode: "everyday",
    title: "WhatsApp forward",
    language: "en-IN",
    text: "**URGENT** Pay ₹1,50,000 by 5 pm today — https://bank.example/pay 🎉",
  },
  {
    id: "everyday-bill-hi",
    mode: "everyday",
    title: "बिजली का बिल",
    language: "hi-IN",
    text: "बिजली बिल: कुल ₹2,450 /- जमा करें, अंतिम तारीख 30 दिसंबर। **ध्यान दें** — विलंब शुल्क लगेगा।",
  },
  {
    id: "everyday-medicine",
    mode: "everyday",
    title: "Medicine strip",
    language: "en-IN",
    text: 'Paracetamol 500 mg — take 1 tablet after food. <break time="1s"/> Do not exceed 3 tablets in 24 hours.',
  },
  {
    id: "everyday-notice",
    mode: "everyday",
    title: "School notice",
    language: "en-IN",
    text: "School notice: **PTM** on Saturday at 10 am. Please bring the report card. Visit https://school.example 🎒",
  },
  {
    id: "story-moon",
    mode: "story",
    title: "Mitthu and the moon",
    language: "en-IN",
    text: '<happy>Once upon a time, a little parrot named Mitthu lived on a mango tree.</happy> <break time="1s"/> Every night he watched the moon and wondered: <whisper>is the moon a big yellow mango?</whisper>',
  },
  {
    id: "story-hindi",
    mode: "story",
    title: "मिट्ठू और चाँद",
    language: "hi-IN",
    text: "<खुश>एक छोटा तोता मिट्ठू आम के पेड़ पर रहता था।</खुश> <break time=\"1s\"/> हर रात वह चाँद को देखता और सोचता — क्या चाँद एक बड़ा पीला आम है?",
  },
  {
    id: "study-notes",
    mode: "study",
    title: "Photosynthesis notes",
    language: "en-IN",
    text: "**Photosynthesis** — plants make food using sunlight. Steps: 1) Light absorption 2) Water splitting 3) CO₂ fixation. Read more: https://bio.example",
  },
  {
    id: "study-hindi",
    mode: "study",
    title: "प्रकाश संश्लेषण",
    language: "hi-IN",
    text: "**प्रकाश संश्लेषण** — पौधे सूरज की रोशनी से भोजन बनाते हैं। कदम: 1) रोशनी सोखना 2) पानी टूटना 3) CO₂ जुड़ना।",
  },
  {
    id: "dev-script",
    mode: "dev",
    title: "Script with SSML, markdown and rupees",
    language: "en-IN",
    text: '<break time="1s"/>**Listen** to ₹1,50,000 on SQL. <खुश>Great!</खुश>',
  },
];

async function main(): Promise<void> {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  const ttsModel = process.env.TTS_MODEL?.trim();
  if (!apiKey || !ttsModel) {
    console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
    process.exit(1);
  }
  const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
  const rules = loadAllRules();
  const audioDir = join("web", "public", "audio", "consumer");
  mkdirSync(audioDir, { recursive: true });

  const out: Record<string, unknown>[] = [];
  for (const ex of EXAMPLES) {
    const lang = findLanguage(ex.language);
    const sh = shield(ex.text, rules);
    const chunks = sh.chunks.length > 0 ? sh.chunks : [sh.text || ex.text];
    const buffers: Buffer[] = [];
    for (const chunk of chunks) {
      const tts = await client.tts({ text: chunk, language_code: lang.code, speaker: lang.voice, output_audio_codec: "mp3" } as TtsRequest);
      if (!tts.ok || !tts.audio) {
        console.error(`FAILED ${ex.id}: ${tts.error ?? `HTTP ${tts.status}`}`);
        process.exit(1);
      }
      buffers.push(tts.audio);
    }
    const audio = concatProxyAudio(buffers, "mp3");
    const file = join(audioDir, `${ex.id}.mp3`);
    writeFileSync(file, audio);
    out.push({
      id: ex.id,
      mode: ex.mode,
      title: ex.title,
      text: ex.text,
      cleaned: sh.text,
      fixes: plainFixes(sh.applied),
      applied: sh.applied.map((a) => a.ruleId),
      audioFile: `audio/consumer/${ex.id}.mp3`,
      language: lang.code,
      voice: lang.voice,
      chunks: chunks.length,
      shieldMs: Math.round(sh.elapsedMs * 100) / 100,
      bytes: audio.length,
    });
    console.log(`${ex.id.padEnd(20)} ${lang.code}  ${String(audio.length).padStart(7)} bytes  fixes: ${plainFixes(sh.applied).join(" | ") || "(none)"}`);
  }
  mkdirSync(join("web", "public", "data"), { recursive: true });
  writeFileSync(join("web", "public", "data", "consumer.json"), JSON.stringify({ generatedAt: new Date().toISOString(), examples: out }, null, 2) + "\n");
  console.log(`wrote web/public/data/consumer.json (${out.length} examples)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
