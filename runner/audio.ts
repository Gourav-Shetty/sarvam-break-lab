import { spawn } from "node:child_process";
import type { AudioMetrics } from "./types";

export interface WavInfo {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  samples: Int16Array;
}

/** Parse a PCM16 RIFF/WAVE buffer. Throws on anything else. */
export function parseWav(buf: Buffer): WavInfo {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Not a RIFF/WAVE buffer");
  }
  let offset = 12;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let data: Buffer | null = null;

  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      const audioFormat = buf.readUInt16LE(body);
      if (audioFormat !== 1) throw new Error(`Unsupported WAV format: ${audioFormat}`);
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bitsPerSample = buf.readUInt16LE(body + 14);
    } else if (id === "data") {
      data = buf.subarray(body, Math.min(body + size, buf.length));
      break;
    }
    offset = body + size + (size % 2);
  }

  if (!data || !channels || !sampleRate) throw new Error("WAV missing fmt or data chunk");
  if (bitsPerSample !== 16) throw new Error(`Unsupported WAV bit depth: ${bitsPerSample}`);

  const sampleCount = Math.floor(data.length / 2);
  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) samples[i] = data.readInt16LE(i * 2);
  return { sampleRate, channels, bitsPerSample, samples };
}

/** Duration, RMS, peak, clipping ratio and silence ratio of a PCM16 clip. */
export function computeMetrics(wav: WavInfo): AudioMetrics {
  const { samples, sampleRate, channels } = wav;
  const n = samples.length;
  if (n === 0) {
    return { durationSec: 0, rms: 0, peak: 0, clippingRatio: 0, silenceRatio: 1, leadingSilenceSec: 0, maxStallSec: 0, stallCount: 0 };
  }

  let sumSq = 0;
  let peakAbs = 0;
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[i] / 32768;
    sumSq += v * v;
    const abs = Math.abs(samples[i]);
    if (abs > peakAbs) peakAbs = abs;
    if (abs >= 32760) clipped++;
  }

  const windowLen = Math.max(1, Math.round(sampleRate * 0.02) * channels);
  let windows = 0;
  let silentWindows = 0;
  let firstVoiced: number | null = null;
  let lastVoicedEnd: number | null = null;
  let stallCount = 0;
  let maxStallSec = 0;
  for (let start = 0; start < n; start += windowLen) {
    const end = Math.min(start + windowLen, n);
    let ws = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i] / 32768;
      ws += v * v;
    }
    const wrms = Math.sqrt(ws / (end - start));
    const voiced = wrms >= 0.01;
    if (!voiced) silentWindows++;
    windows++;
    const tStart = start / channels / sampleRate;
    const tEnd = end / channels / sampleRate;
    if (voiced) {
      if (firstVoiced === null) firstVoiced = tStart;
      if (lastVoicedEnd !== null) {
        const gap = tStart - lastVoicedEnd;
        if (gap > 0.8) {
          stallCount++;
          if (gap > maxStallSec) maxStallSec = gap;
        }
      }
      lastVoicedEnd = tEnd;
    }
  }

  const durationSec = n / channels / sampleRate;
  return {
    durationSec,
    rms: Math.sqrt(sumSq / n),
    peak: peakAbs / 32768,
    clippingRatio: clipped / n,
    silenceRatio: windows ? silentWindows / windows : 0,
    leadingSilenceSec: firstVoiced === null ? durationSec : firstVoiced,
    maxStallSec,
    stallCount,
  };
}

/** Downsampled peak envelope for waveform rendering (values 0..1). */
export function computePeaks(wav: WavInfo, bars = 60): number[] {
  const n = wav.samples.length;
  if (n === 0) return [];
  const bucket = Math.max(1, Math.floor(n / bars));
  const out: number[] = [];
  for (let b = 0; b < bars; b++) {
    const start = b * bucket;
    const end = Math.min(n, start + bucket);
    if (start >= n) {
      out.push(0);
      continue;
    }
    let peak = 0;
    for (let i = start; i < end; i++) {
      const a = Math.abs(wav.samples[i]);
      if (a > peak) peak = a;
    }
    out.push(Math.round((peak / 32768) * 1000) / 1000);
  }
  return out;
}

/** Decode any ffmpeg-readable audio buffer to mono 16 kHz PCM16 WAV. */
export function toWav(buf: Buffer, _ext: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-f", "wav", "pipe:1",
    ]);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    proc.stdout.on("data", (d: Buffer) => out.push(d));
    proc.stderr.on("data", (d: Buffer) => err.push(d));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(out));
      else reject(new Error(`ffmpeg exited ${code}: ${Buffer.concat(err).toString().slice(0, 300)}`));
    });
    proc.stdin.end(buf);
  });
}
