import "dotenv/config";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assertPublicSafe, scrubRun, type Secrets } from "../runner/scrub";
import type { RunResult } from "../runner/types";
import type { ShowcaseResult } from "../runner/showcase";

const modelId = process.env.TTS_MODEL?.trim() ?? "";
const previewHost = process.env.PREVIEW_HOST?.trim() ?? "";
const apiKey = process.env.SARVAM_API_KEY?.trim();
if (!modelId) {
  console.error("TTS_MODEL is not set in .env — refusing to export without a secret scan.");
  process.exit(1);
}
const secrets: Secrets = { modelId, previewHost, apiKey };

const runsDir = "out/runs";
const runs = readdirSync(runsDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ f, m: statSync(join(runsDir, f)).mtimeMs }))
  .sort((a, b) => b.m - a.m);
if (runs.length === 0) {
  console.error("No runs in out/runs — run `npm run run:suite` first.");
  process.exit(1);
}

const rawRun = JSON.parse(readFileSync(join(runsDir, runs[0].f), "utf8")) as RunResult;
const run = scrubRun(rawRun);

const publicAudioDir = join("web", "public", "audio");
const publicDataDir = join("web", "public", "data");
mkdirSync(publicAudioDir, { recursive: true });
mkdirSync(publicDataDir, { recursive: true });

let converted = 0;
for (const c of run.cases) {
  if (!c.audioFile) continue;
  const src = join("out", c.audioFile);
  if (!existsSync(src)) {
    delete c.audioFile;
    continue;
  }
  const dest = join(publicAudioDir, `${c.caseId}.mp3`);
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", src, "-ac", "1", "-b:a", "64k", dest]);
    c.audioFile = `audio/${c.caseId}.mp3`;
    converted++;
  } catch {
    delete c.audioFile;
  }
}

assertPublicSafe(run, secrets);
writeFileSync(join(publicDataDir, "break-board.json"), JSON.stringify(run, null, 2));

let showcaseOut: unknown = null;
const showcasePath = join("out", "showcase", "showcase.json");
const showcaseMp3 = join("out", "showcase", "last-train-home.mp3");
if (existsSync(showcasePath) && existsSync(showcaseMp3)) {
  const s = JSON.parse(readFileSync(showcasePath, "utf8")) as ShowcaseResult;
  copyFileSync(showcaseMp3, join(publicAudioDir, "showcase.mp3"));
  showcaseOut = {
    title: s.title,
    audioFile: "audio/showcase.mp3",
    durationSec: s.durationSec,
    captions: s.captions,
    lines: s.lines.map((l) => ({
      line: l.line,
      takes: l.takes.map((t) => ({ take: t.take, warnings: t.warnings, verdict: t.verdict })),
      chosenTake: l.chosenTake,
      reason: l.reason,
    })),
  };
  assertPublicSafe(showcaseOut, secrets);
  writeFileSync(join(publicDataDir, "showcase.json"), JSON.stringify(showcaseOut, null, 2));
}

console.log(`exported run ${run.runId}: ${run.cases.length} cases, ${converted} clips`);
console.log(`showcase: ${showcaseOut ? "exported (redacted)" : "not built yet"}`);
console.log("wrote web/public/data/break-board.json" + (showcaseOut ? " and web/public/data/showcase.json" : ""));
