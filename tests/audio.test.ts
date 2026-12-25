import { describe, it, expect } from "vitest";
import { parseWav, computeMetrics, computePeaks } from "../runner/audio";

function makeWav(samples: Int16Array, sampleRate = 22050): Buffer {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(samples[i], 44 + i * 2);
  return buf;
}

function sine(n: number, freq: number, amp: number, sampleRate = 22050): Int16Array {
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.round(Math.sin((2 * Math.PI * freq * i) / sampleRate) * amp * 32767);
  return out;
}

function square(n: number, value: number): Int16Array {
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = i % 2 === 0 ? value : -value;
  return out;
}

describe("audio", () => {
  it("parses a 1s 440Hz sine: duration ~1s, rms ~0.7, no clipping", () => {
    const wav = parseWav(makeWav(sine(22050, 440, 0.9)));
    const m = computeMetrics(wav);
    expect(m.durationSec).toBeCloseTo(1, 1);
    expect(m.rms).toBeGreaterThan(0.5);
    expect(m.clippingRatio).toBe(0);
  });
  it("detects clipping on a full-scale square wave", () => {
    const m = computeMetrics(parseWav(makeWav(square(22050, 32767))));
    expect(m.clippingRatio).toBeGreaterThan(0.5);
  });
  it("reports silence ratio ~1 for silence", () => {
    const m = computeMetrics(parseWav(makeWav(new Int16Array(22050))));
    expect(m.silenceRatio).toBeGreaterThan(0.95);
    expect(m.rms).toBe(0);
  });
  it("throws on non-WAV bytes", () => expect(() => parseWav(Buffer.from("not a wav"))).toThrow());
  it("measures leading silence and mid-clip stalls", () => {
    const silence = (sec: number) => new Int16Array(Math.round(22050 * sec));
    const parts = [silence(0.5), sine(22050, 440, 0.5), silence(1.0), sine(22050, 440, 0.5)];
    const all = new Int16Array(parts.reduce((a, p) => a + p.length, 0));
    let off = 0;
    for (const p of parts) { all.set(p, off); off += p.length; }
    const m = computeMetrics(parseWav(makeWav(all)));
    expect(m.leadingSilenceSec).toBeGreaterThan(0.45);
    expect(m.leadingSilenceSec).toBeLessThan(0.6);
    expect(m.stallCount).toBe(1);
    expect(m.maxStallSec).toBeGreaterThan(0.9);
    expect(m.maxStallSec).toBeLessThan(1.1);
  });
  it("computes a 60-bar peak envelope in 0..1", () => {
    const peaks = computePeaks(parseWav(makeWav(sine(22050, 440, 0.5))));
    expect(peaks).toHaveLength(60);
    expect(Math.max(...peaks)).toBeGreaterThan(0.3);
    expect(Math.min(...peaks)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...peaks)).toBeLessThanOrEqual(1);
  });
  it("reports no stalls for a continuous tone", () => {
    const m = computeMetrics(parseWav(makeWav(sine(44100, 440, 0.5))));
    expect(m.leadingSilenceSec).toBeLessThan(0.05);
    expect(m.stallCount).toBe(0);
    expect(m.maxStallSec).toBe(0);
  });
});
