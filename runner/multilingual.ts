import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { computeMetrics, parseWav } from "./audio";
import { loadRules, shield } from "./shield";
import type { SarvamClient } from "./sarvam";
import type { TtsRequest } from "./types";

export interface LanguageSpec {
  code: string;
  name: string;
  voice: string;
}

export const INDIAN_LANGUAGES: LanguageSpec[] = [
  { code: "hi-IN", name: "Hindi", voice: "roopa_hi_companion" },
  { code: "bn-IN", name: "Bengali", voice: "bimal_bn_suspense" },
  { code: "ta-IN", name: "Tamil", voice: "gokul_ta_narration" },
  { code: "te-IN", name: "Telugu", voice: "kavitha_te_narration" },
  { code: "gu-IN", name: "Gujarati", voice: "roopa_hi_companion" },
  { code: "kn-IN", name: "Kannada", voice: "suchitra_kn_narration" },
  { code: "ml-IN", name: "Malayalam", voice: "roopa_hi_companion" },
  { code: "mr-IN", name: "Marathi", voice: "mrunal_mr_narration" },
  { code: "pa-IN", name: "Punjabi", voice: "harpreet_pa_narration" },
  { code: "od-IN", name: "Odia", voice: "roopa_hi_companion" },
];

export const MULTILINGUAL_SOURCE = "The last train leaves at midnight. Please listen carefully.";

export interface MultilingualItem {
  language_code: string;
  language: string;
  voice: string;
  translated: string;
  shielded: string;
  chunks: string[];
  audioFile?: string;
  transcript?: string;
  detectedLanguage?: string | null;
  durationSec?: number;
  latencyMs: number;
  ok: boolean;
  reason?: string;
}

export interface MultilingualResult {
  source: string;
  items: MultilingualItem[];
}

/**
 * One trap, ten Indian languages: Mayura translates the source, the shield strips
 * the SSML break and verbalizes INR, the early-access model speaks it, Saaras
 * transcribes it back.
 */
export async function runMultilingual(
  client: Pick<SarvamClient, "translate" | "tts" | "stt">,
  opts: { outDir?: string; source?: string; baselinePath?: string; languages?: LanguageSpec[] } = {},
): Promise<MultilingualResult> {
  const outDir = opts.outDir ?? "out";
  const source = opts.source ?? MULTILINGUAL_SOURCE;
  const baseline = loadRules(opts.baselinePath ?? "data/shield-rules.json").rules;
  const languages = opts.languages ?? INDIAN_LANGUAGES;
  const dir = join(outDir, "multilingual");
  mkdirSync(dir, { recursive: true });

  const items: MultilingualItem[] = [];
  for (const lang of languages) {
    const base: MultilingualItem = {
      language_code: lang.code,
      language: lang.name,
      voice: lang.voice,
      translated: "",
      shielded: "",
      chunks: [],
      latencyMs: 0,
      ok: false,
    };
    const tr = await client.translate(source, lang.code);
    if (!tr.ok || !tr.text) {
      items.push({ ...base, reason: tr.error ?? "translate failed" });
      continue;
    }
    const trap = `<break time="1s"/>${tr.text}`;
    const sh = shield(trap, baseline);
    const tts = await client.tts({ text: sh.chunks[0] ?? sh.text, language_code: lang.code, speaker: lang.voice } as TtsRequest);
    if (!tts.ok || !tts.audio) {
      items.push({ ...base, translated: tr.text, shielded: sh.text, chunks: sh.chunks, latencyMs: tts.latencyMs, reason: tts.error ?? `HTTP ${tts.status}` });
      continue;
    }
    const file = join(dir, `${lang.code}.wav`);
    writeFileSync(file, tts.audio);
    let durationSec = 0;
    try {
      durationSec = computeMetrics(parseWav(tts.audio)).durationSec;
    } catch {
      durationSec = 0;
    }
    const stt = await client.stt(tts.audio, `${lang.code}.wav`);
    const ok = durationSec > 0.3 && stt.ok && Boolean(stt.transcript && stt.transcript.trim().length > 0);
    items.push({
      ...base,
      translated: tr.text,
      shielded: sh.text,
      chunks: sh.chunks,
      audioFile: `multilingual/${lang.code}.wav`,
      transcript: stt.transcript,
      detectedLanguage: stt.languageCode ?? null,
      durationSec,
      latencyMs: tts.latencyMs,
      ok,
      reason: ok ? undefined : stt.error ?? "empty transcript",
    });
  }
  return { source, items };
}
