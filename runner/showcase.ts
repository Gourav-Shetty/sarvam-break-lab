import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { computeMetrics, parseWav } from "./audio";
import { detectTagLeak, TAGS } from "./text";
import type { SarvamClient } from "./sarvam";
import type { TtsRequest } from "./types";

export interface ShowcaseLine {
  id: string;
  speaker: string;
  language_code: string;
  text: string;
  tags: string[];
}

export interface ShowcaseScript {
  title: string;
  brief: string;
  lines: ShowcaseLine[];
}

export interface ShowcaseTake {
  take: number;
  requestId?: string;
  warnings: string[];
  audioFile: string;
  verdict: "PASS" | "FAIL";
  transcript?: string;
  durationSec: number;
  rejectedReason?: string;
}

export interface ShowcaseLineResult {
  line: ShowcaseLine;
  takes: ShowcaseTake[];
  chosenTake: number;
  reason: string;
}

export interface ShowcaseCaption {
  index: number;
  start: number;
  end: number;
  text: string;
  speaker: string;
  tags: string[];
}

export interface ShowcaseResult {
  title: string;
  audioFile: string;
  durationSec: number;
  captions: ShowcaseCaption[];
  lines: ShowcaseLineResult[];
}

const SAMPLE_RATE = 22050;
const GAP_SEC = 0.25;

export function validateScript(script: ShowcaseScript): string[] {
  const problems: string[] = [];
  if (!script.title?.trim()) problems.push("title is required");
  if (!Array.isArray(script.lines) || script.lines.length === 0) {
    problems.push("script needs at least one line");
    return problems;
  }
  const ids = new Set<string>();
  for (const line of script.lines) {
    if (ids.has(line.id)) problems.push(`duplicate line id: ${line.id}`);
    ids.add(line.id);
    if (!line.speaker) problems.push(`${line.id}: speaker is required`);
    else if (line.speaker !== line.speaker.toLowerCase()) problems.push(`${line.id}: speaker must be lowercase`);
    if (!line.language_code) problems.push(`${line.id}: language_code is required`);
    if (!line.text || line.text.length > 500) problems.push(`${line.id}: text must be 1-500 chars (is ${line.text?.length ?? 0})`);
    for (const tag of line.tags ?? []) {
      if (!(TAGS as readonly string[]).includes(tag)) problems.push(`${line.id}: unknown tag ${tag}`);
    }
  }
  return problems;
}

function makeSilenceWav(seconds: number): Buffer {
  const n = Math.round(seconds * SAMPLE_RATE);
  const dataSize = n * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

export async function buildShowcase(
  client: Pick<SarvamClient, "tts" | "stt">,
  script: ShowcaseScript,
  opts: { takes?: number; outDir?: string } = {},
): Promise<ShowcaseResult> {
  const takes = Math.max(1, opts.takes ?? 2);
  const outDir = opts.outDir ?? "out";
  const showcaseDir = join(outDir, "showcase");
  const clipsDir = join(showcaseDir, "clips");
  mkdirSync(clipsDir, { recursive: true });

  const lineResults: ShowcaseLineResult[] = [];
  const chosenClips: { file: string; durationSec: number; line: ShowcaseLine }[] = [];

  for (const line of script.lines) {
    const lineTakes: ShowcaseTake[] = [];
    for (let t = 1; t <= takes; t++) {
      const req = { text: line.text, language_code: line.language_code, speaker: line.speaker } as TtsRequest;
      const tts = await client.tts(req);
      if (!tts.ok || !tts.audio) {
        lineTakes.push({
          take: t,
          requestId: tts.requestId,
          warnings: tts.warnings,
          audioFile: "",
          verdict: "FAIL",
          durationSec: 0,
          rejectedReason: tts.error ?? "tts failed",
        });
        continue;
      }
      const file = join(clipsDir, `${line.id}-take${t}.wav`);
      writeFileSync(file, tts.audio);
      let durationSec = 0;
      try {
        durationSec = computeMetrics(parseWav(tts.audio)).durationSec;
      } catch {
        durationSec = 0;
      }
      let transcript: string | undefined;
      let rejectedReason: string | undefined;
      if (tts.warnings.length > 0) rejectedReason = `warnings: ${tts.warnings.join("; ")}`;
      if (durationSec > 0 && durationSec <= 29) {
        const stt = await client.stt(tts.audio, `${line.id}-take${t}.wav`);
        if (stt.ok) {
          transcript = stt.transcript;
          const leaked = detectTagLeak(stt.transcript ?? "", line.tags);
          if (leaked.length > 0) rejectedReason = rejectedReason ?? `tag leak: ${leaked.join(", ")}`;
        }
      }
      lineTakes.push({
        take: t,
        requestId: tts.requestId,
        warnings: tts.warnings,
        audioFile: file,
        verdict: rejectedReason ? "FAIL" : "PASS",
        transcript,
        durationSec,
        rejectedReason,
      });
    }

    const cleanIdx = lineTakes.findIndex((tk) => tk.verdict === "PASS");
    const chosenIdx = cleanIdx >= 0 ? cleanIdx : 0;
    const reason = cleanIdx >= 0 ? `take ${lineTakes[chosenIdx].take} clean` : "no clean take";
    lineResults.push({ line, takes: lineTakes, chosenTake: chosenIdx, reason });
    const chosen = lineTakes[chosenIdx];
    if (chosen?.audioFile) chosenClips.push({ file: chosen.audioFile, durationSec: chosen.durationSec, line });
  }

  if (chosenClips.length === 0) throw new Error("showcase produced no audio");

  const silenceFile = join(clipsDir, "_silence.wav");
  writeFileSync(silenceFile, makeSilenceWav(GAP_SEC));

  const inputs: string[] = [];
  const filterParts: string[] = [];
  let inputIndex = 0;
  chosenClips.forEach((clip, i) => {
    inputs.push("-i", clip.file);
    filterParts.push(`[${inputIndex}:a]`);
    inputIndex++;
    if (i < chosenClips.length - 1) {
      inputs.push("-i", silenceFile);
      filterParts.push(`[${inputIndex}:a]`);
      inputIndex++;
    }
  });
  const filter = `${filterParts.join("")}concat=n=${inputIndex}:v=0:a=1[out]`;
  const outFile = join(showcaseDir, "last-train-home.mp3");
  execFileSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    ...inputs,
    "-filter_complex", filter,
    "-map", "[out]",
    "-c:a", "libmp3lame", "-b:a", "96k",
    outFile,
  ]);

  let cursor = 0;
  const captions: ShowcaseCaption[] = [];
  chosenClips.forEach((clip, i) => {
    const start = cursor;
    const end = start + clip.durationSec;
    captions.push({ index: i, start, end, text: clip.line.text, speaker: clip.line.speaker, tags: clip.line.tags });
    cursor = end + (i < chosenClips.length - 1 ? GAP_SEC : 0);
  });

  return { title: script.title, audioFile: "showcase/last-train-home.mp3", durationSec: cursor, captions, lines: lineResults };
}
