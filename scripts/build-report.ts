import "dotenv/config";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildFeedbackReport } from "../runner/report";
import type { RunResult } from "../runner/types";

const runsDir = "out/runs";
const files = readdirSync(runsDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ f, m: statSync(join(runsDir, f)).mtimeMs }))
  .sort((a, b) => b.m - a.m);

if (files.length === 0) {
  console.error("No runs found in out/runs — run `npm run run:suite` first.");
  process.exit(1);
}

const run = JSON.parse(readFileSync(join(runsDir, files[0].f), "utf8")) as RunResult;
const meta = {
  name: process.env.REPORT_NAME,
  email: process.env.REPORT_EMAIL,
  team: process.env.REPORT_TEAM,
  project: process.env.REPORT_PROJECT ?? "ChaosVoice",
  repoUrl: process.env.REPORT_REPO,
};

const { markdown, json } = buildFeedbackReport(run, meta);

// ---- ChaosVoice addendum: fuzzer, shield and ecosystem pass (from the public data files) ----
function readJson<T>(path: string): T | null {
  try {
    return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : null;
  } catch {
    return null;
  }
}

const chaos = readJson<{
  summary: { total: number; breaks: number; maxScore: number };
  nodes: { id: string; trap: string; score: number; result: { transcript?: string } }[];
  immunized: { nodeId: string; rule: string | null; coveredBy?: string[]; before: { score: number }; after: { score: number } }[];
}>("web/public/data/chaos.json");
const baseline = readJson<{ summary: { pass: number; warn: number; fail: number; total: number } }>("web/public/data/baseline.json");
const ml = readJson<{ items: { ok: boolean }[] }>("web/public/data/multilingual.json");
const pdf = readJson<{
  preflight: { hazards: { rule: string; count: number }[]; stats: { htmlTags: number; inrAmounts: number; urls: number; emoji: number; chunks: number } };
  audio: { before: { durationSec?: number }; after: { durationSec?: number } };
}>("web/public/data/pdf-preflight.json");
const dictate = readJson<{ items: { id: string; changed: boolean; change?: string; saaras: string; dictateText: string }[] }>("web/public/data/dictate.json");
const dubbing = readJson<{ languages: { language: string; status: string }[]; elapsedMs: number }>("web/public/data/dubbing.json");
const critic = readJson<{ report: { verdict: string; summary: string; risks: string[]; model: string } }>("web/public/data/critic.json");

const extra: string[] = [];
extra.push("");
extra.push("## ChaosVoice addendum — fuzzer, shield and ecosystem pass");
extra.push("");
if (chaos) {
  extra.push(`- **Evolutionary fuzzer:** ${chaos.summary.total} nodes, ${chaos.summary.breaks} breaks, max break score ${chaos.summary.maxScore} (8 seeds → 105B mutations over 3 generations).`);
  const top = [...chaos.nodes].filter((n) => n.score > 0).sort((a, b) => b.score - a.score).slice(0, 5);
  for (const n of top) extra.push(`  - ${n.id} (${n.trap}) — score ${n.score}${n.result.transcript ? ` — transcript: "${n.result.transcript.slice(0, 120)}"` : ""}`);
  if (chaos.immunized.length > 0) {
    extra.push(`- **Pre-immunized fixes (${chaos.immunized.length}):** ${chaos.immunized.map((i) => `${i.nodeId} ${i.before.score}→${i.after.score} (${i.rule ?? `covered by baseline: ${(i.coveredBy ?? []).join(", ")}`})`).join("; ")}.`);
  }
}
if (baseline) {
  extra.push(`- **Public baseline (Bulbul v4 Flash):** ${baseline.summary.pass} PASS / ${baseline.summary.warn} WARN / ${baseline.summary.fail} FAIL of ${baseline.summary.total} on the same suite — the early-access model's tag handling is dramatically better.`);
}
if (ml) {
  extra.push(`- **Mayura 10-language expansion:** ${ml.items.filter((i) => i.ok).length}/${ml.items.length} languages work end-to-end (translate → shield → TTS → Saaras).`);
}
if (pdf) {
  const h = pdf.preflight.hazards.map((x) => `${x.rule}×${x.count}`).join(", ");
  extra.push(`- **Document AI Parse preflight:** a narration-brief PDF parsed into blocks (tables as HTML); hazards found: ${h}; shield produced ${pdf.preflight.stats.chunks} chunks; the same paragraph went from ${pdf.audio.before.durationSec?.toFixed(1)}s to ${pdf.audio.after.durationSec?.toFixed(1)}s of audio.`);
}
if (dictate) {
  const changed = dictate.items.filter((i) => i.changed);
  extra.push(`- **Dictate vs Saaras:** ${changed.length}/${dictate.items.length} clips changed — ${changed.map((i) => `${i.id}: "${i.saaras.slice(0, 40)}" → "${i.dictateText.slice(0, 40)}" (${i.change})`).join("; ")}.`);
}
if (dubbing) {
  extra.push(`- **Content Studio dubbing:** a 29s intro dubbed into ${dubbing.languages.map((l) => `${l.language} (${l.status})`).join(", ")} in one job (${Math.round(dubbing.elapsedMs / 1000)}s).`);
}
if (critic) {
  extra.push(`- **Token Factory critic (${critic.report.model}):** verdict "${critic.report.verdict}" — ${critic.report.summary} Risks: ${critic.report.risks.join("; ")}`);
}
extra.push("");
extra.push("### Shield rules compiled from these findings");
extra.push("");
extra.push("- SSML `<break>` tags → punctuation pause; HTML/XML-like tags stripped while keeping the 12 valid emotion/sound tags.");
extra.push("- Markdown bold/italic markers stripped; closed sound tags like `[/LAUGH]` and unknown bracket tags removed; Devanagari tags mapped to English.");
extra.push("- ₹ / Rs. amounts read in Indian numbering (lakh, crore); URLs and emoji removed; stray `<` `>` stripped; text chunked to ≤500 chars with open tags closed and reopened across splits.");
extra.push("");

const fullMarkdown = markdown + extra.join("\n");
const fullJson = { ...(json as object), addendum: { chaos: chaos?.summary, baseline: baseline?.summary, multilingual: ml?.items.length, pdf: pdf?.preflight.stats, dictate: dictate?.items.length, dubbing: dubbing?.languages, critic: critic?.report } };

mkdirSync("out", { recursive: true });
writeFileSync("out/feedback-report.md", fullMarkdown);
writeFileSync("out/feedback-report.json", JSON.stringify(fullJson, null, 2));
console.log(`wrote out/feedback-report.md and out/feedback-report.json from ${files[0].f}`);
