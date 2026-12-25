import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { computeMetrics, parseWav } from "../runner/audio";
import { preflightDocument } from "../runner/pdf-preflight";
import { SarvamClient } from "../runner/sarvam";
import { loadRules } from "../runner/shield";
import { shield } from "../runner/shield-core";

const apiKey = process.env.SARVAM_API_KEY?.trim();
const ttsModel = process.env.TTS_MODEL?.trim();
if (!apiKey || !ttsModel) {
  console.error("Missing SARVAM_API_KEY or TTS_MODEL in .env");
  process.exit(1);
}

const pdfPath = "assets/pdf-preflight/last-train-home-brief.pdf";
if (!existsSync(pdfPath)) {
  console.error(`Missing ${pdfPath}`);
  process.exit(1);
}

const client = new SarvamClient({ apiKey, ttsModel, outDir: "out" });
const outDir = "out/pdf-preflight";
mkdirSync(outDir, { recursive: true });

console.log("Document AI Parse: last-train-home-brief.pdf");
const parsed = await client.parseDocument(readFileSync(pdfPath), "last-train-home-brief.pdf", { language: "en-IN", outputFormat: "md" });
if (!parsed.ok || !parsed.blocks) {
  console.error(`Parse failed: ${parsed.error}`);
  process.exit(1);
}
console.log(`Parsed ${parsed.pages} page(s), ${parsed.blocks.length} blocks`);

const rules = loadRules("data/shield-rules.json").rules;
const preflight = preflightDocument(parsed.blocks, rules, parsed.pages ?? 0);
console.log(`Hazards: ${preflight.hazards.map((h) => `${h.rule}×${h.count}`).join(", ")}`);
console.log(`Shield: ${preflight.stats.rawChars} chars → ${preflight.stats.shieldedChars} chars, ${preflight.chunks.length} chunk(s), ${preflight.applied.length} rule(s)`);

const speaker = "aparna_en_companion";
// Same paragraph before and after: the overview, with rupee amounts, a URL and an emoji.
const overview = parsed.blocks.find((b) => b.text.includes("twelve-minute"))?.text ?? preflight.raw.slice(0, 300);
const budgetAt = overview.indexOf("The total production budget");
const rawExcerpt = budgetAt >= 0 ? overview.slice(budgetAt) : overview;
const healedExcerpt = shield(rawExcerpt, rules).text;

async function synth(text: string, name: string) {
  const tts = await client.tts({ text, language_code: "en-IN", speaker } as never);
  if (!tts.ok || !tts.audio) {
    return { ok: false, error: tts.error ?? `HTTP ${tts.status}`, latencyMs: tts.latencyMs, text };
  }
  const file = `${outDir}/${name}.wav`;
  writeFileSync(file, tts.audio);
  let durationSec = 0;
  try {
    durationSec = computeMetrics(parseWav(tts.audio)).durationSec;
  } catch {
    durationSec = 0;
  }
  const stt = await client.stt(tts.audio, `${name}.wav`);
  return {
    ok: true,
    file: `pdf-preflight/${name}.wav`,
    text,
    transcript: stt.transcript ?? "",
    durationSec,
    latencyMs: tts.latencyMs,
    warnings: tts.warnings,
  };
}

console.log("Synthesizing raw excerpt (before) and shielded chunk 1 (after)…");
const before = await synth(rawExcerpt, "before");
const after = await synth(healedExcerpt, "after");
console.log(`before: ${before.ok ? `ok, ${before.durationSec?.toFixed(1)}s` : `FAILED (${before.error})`}`);
console.log(`after:  ${after.ok ? `ok, ${after.durationSec?.toFixed(1)}s` : `FAILED (${after.error})`}`);

const out = {
  source: {
    file: "assets/pdf-preflight/last-train-home-brief.pdf",
    pages: parsed.pages ?? 0,
    blocks: parsed.blocks.length,
    layoutTags: [...new Set(parsed.blocks.map((b) => b.layoutTag))],
  },
  preflight,
  audio: { before, after },
};
writeFileSync(`${outDir}/latest.json`, JSON.stringify(out, null, 2));
console.log(`Wrote ${outDir}/latest.json`);
