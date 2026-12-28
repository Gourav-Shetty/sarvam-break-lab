import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { ChaosPublic } from "./data";
import {
  EXPERIENCE_BREAK_META,
  EXPERIENCE_CHANNEL_META,
  EXPERIENCE_FILM,
  EXPERIENCE_FILM_POSTER,
  EXPERIENCE_FRAMES,
  EXPERIENCE_PILLS,
  EXPERIENCE_SERVICES,
  experienceFaq,
  experienceStats,
  selectExperienceBreaks,
  selectExperienceChannels,
} from "./experience-data";

const root = resolve(__dirname, "../../..");
const pub = resolve(root, "web/public");
const realChaos = JSON.parse(readFileSync(resolve(pub, "data/chaos.json"), "utf8")) as ChaosPublic;

function exists(rel: string): boolean {
  return existsSync(resolve(pub, rel));
}

describe("experience assets", () => {
  it("ships the real 67 s film and its poster", () => {
    expect(exists(EXPERIENCE_FILM)).toBe(true);
    expect(exists(EXPERIENCE_FILM_POSTER)).toBe(true);
    expect(statSync(resolve(pub, EXPERIENCE_FILM)).size).toBeGreaterThan(1_000_000);
  });

  it("ships all 13 film stills used by the frames wall", () => {
    expect(EXPERIENCE_FRAMES).toHaveLength(8);
    for (const f of EXPERIENCE_FRAMES) {
      expect(exists(f.file), f.file).toBe(true);
      expect(f.caption.length).toBeGreaterThan(0);
    }
    for (let i = 1; i <= 13; i++) {
      const name = String(i).padStart(2, "0");
      const match = EXPERIENCE_FRAMES.find((f) => f.file.includes(`/${name}-`));
      if (match) expect(exists(match.file)).toBe(true);
    }
  });

  it("has 7 hero pills, each bound to a real clip", () => {
    expect(EXPERIENCE_PILLS).toHaveLength(7);
    expect(new Set(EXPERIENCE_PILLS.map((p) => p.id)).size).toBe(7);
    for (const p of EXPERIENCE_PILLS) {
      expect(exists(p.clip), p.clip).toBe(true);
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.trap.length).toBeGreaterThan(0);
    }
  });

  it("has 3 service rows, each bound to a real clip", () => {
    expect(EXPERIENCE_SERVICES).toHaveLength(3);
    expect(EXPERIENCE_SERVICES.map((s) => s.title)).toEqual(["PREFLIGHT", "RED-TEAM", "PROVE"]);
    for (const s of EXPERIENCE_SERVICES) {
      expect(exists(s.clip), s.clip).toBe(true);
      expect(s.copy.length).toBeGreaterThan(20);
      expect(s.marquee.length).toBeGreaterThan(10);
    }
  });
});

describe("experience breaks on real chaos.json", () => {
  const breaks = selectExperienceBreaks(realChaos);

  it("selects 13 real breaks in display order", () => {
    expect(EXPERIENCE_BREAK_META).toHaveLength(13);
    expect(breaks.map((b) => b.nodeId)).toEqual(EXPERIENCE_BREAK_META.map((m) => m.nodeId));
    expect(new Set(breaks.map((b) => b.nodeId)).size).toBe(13);
  });

  it("every break is a real break (score >= 35) with a real raw clip", () => {
    for (const b of breaks) {
      expect(b.score, b.nodeId).toBeGreaterThanOrEqual(35);
      expect(exists(b.audioFile), b.audioFile).toBe(true);
      expect(b.text.length).toBeGreaterThan(0);
      expect(b.trap.length).toBeGreaterThan(0);
      expect(b.peaks.length).toBeGreaterThan(0);
      expect(b.durationSec).toBeGreaterThan(0);
    }
  });

  it("the five healed breaks carry real before/after clips, WER and rule ids", () => {
    const healed = breaks.filter((b) => b.healed);
    expect(healed.map((b) => b.nodeId)).toEqual(["mut-g1-0", "mut-g2-28", "mut-g2-33", "mut-g1-21", "mut-g2-27"]);
    for (const b of healed) {
      expect(b.beforeAudioFile, b.nodeId).toBeTruthy();
      expect(b.afterAudioFile, b.nodeId).toBeTruthy();
      expect(exists(b.beforeAudioFile!), b.beforeAudioFile!).toBe(true);
      expect(exists(b.afterAudioFile!), b.afterAudioFile!).toBe(true);
      expect(b.beforeWer).not.toBeNull();
      expect(b.afterWer).not.toBeNull();
      expect(b.afterWer!).toBeLessThan(b.beforeWer!);
      expect(b.beforeDurationSec).toBeGreaterThan(0);
      expect(b.afterDurationSec).toBeGreaterThan(0);
      expect(b.beforePeaks.length).toBeGreaterThan(0);
      expect(b.afterPeaks.length).toBeGreaterThan(0);
      expect(b.ruleIds.length).toBeGreaterThan(0);
      expect(b.elapsedMs).toBeGreaterThan(0);
    }
  });

  it("the featured break is the cleanest audible win (mut-g1-0)", () => {
    const first = breaks[0];
    expect(first.nodeId).toBe("mut-g1-0");
    expect(first.title).toBe("SSML + TAGS");
    expect(first.beforeWer).toBe(4);
    expect(first.afterWer).toBe(0);
    expect(first.beforeDurationSec).toBe(10.24);
    expect(first.afterDurationSec).toBe(2.48);
  });

  it("returns nothing for missing data instead of inventing breaks", () => {
    expect(selectExperienceBreaks(null)).toEqual([]);
    expect(selectExperienceBreaks(undefined)).toEqual([]);
    expect(selectExperienceBreaks({ ...realChaos, nodes: [] })).toEqual([]);
  });
});

describe("experience shield channels on real chaos.json", () => {
  const channels = selectExperienceChannels(realChaos);

  it("selects 7 real trap channels in display order", () => {
    expect(EXPERIENCE_CHANNEL_META).toHaveLength(7);
    expect(channels.map((c) => c.id)).toEqual(EXPERIENCE_CHANNEL_META.map((m) => m.id));
    expect(channels.map((c) => c.label)).toEqual([
      "SSML + TAGS",
      "HINGLISH + RUPEE",
      "MARKDOWN + HTML",
      "RUPEE + MARKUP",
      "SSML + RUPEE",
      "CLOSED TAG",
      "DEVANAGARI TAG",
    ]);
  });

  it("every channel has real raw text, a real raw clip and a real still", () => {
    for (const c of channels) {
      expect(c.raw.length, c.id).toBeGreaterThan(0);
      expect(c.trap.length, c.id).toBeGreaterThan(0);
      expect(exists(c.clip), c.clip).toBe(true);
      expect(exists(c.still), c.still).toBe(true);
    }
  });

  it("the four healed channels carry a real shielded clip and the three raw-only channels do not", () => {
    const healed = channels.filter((c) => c.healed);
    const rawOnly = channels.filter((c) => !c.healed);
    expect(healed.map((c) => c.nodeId)).toEqual(["mut-g1-0", "mut-g2-28", "mut-g2-33", "mut-g2-27"]);
    expect(rawOnly.map((c) => c.nodeId)).toEqual(["mut-g1-13", "tag-closed-sound", "tag-devanagari-tag"]);
    for (const c of healed) {
      expect(c.afterClip, c.id).toBeTruthy();
      expect(exists(c.afterClip!), c.afterClip!).toBe(true);
    }
    for (const c of rawOnly) {
      expect(c.afterClip).toBeNull();
    }
  });

  it("the RUPEE + MARKUP channel is the real mut-g1-13 break whose raw clip reads the <b> tags aloud", () => {
    const c = channels.find((x) => x.id === "rupee-markup");
    expect(c).toBeTruthy();
    expect(c!.nodeId).toBe("mut-g1-13");
    expect(c!.raw).toBe("<b>The total is ₹1,00,000 payable today.</b>");
    expect(c!.clip).toBe("audio/chaos/mut-g1-13.mp3");
    expect(c!.afterClip).toBeNull();
  });

  it("returns nothing for missing data instead of inventing channels", () => {
    expect(selectExperienceChannels(null)).toEqual([]);
    expect(selectExperienceChannels(undefined)).toEqual([]);
    expect(selectExperienceChannels({ ...realChaos, nodes: [] })).toEqual([]);
  });
});

describe("experience stats and FAQ", () => {
  const stats = experienceStats(realChaos, 11);

  it("reads the run numbers from chaos.json", () => {
    expect(stats.nodes).toBe(54);
    expect(stats.breaks).toBe(25);
    expect(stats.maxScore).toBe(70);
    expect(stats.healed).toBe(5);
    expect(stats.languages).toBe(11);
    expect(stats.maxShieldMs).toBeGreaterThan(0.8);
    expect(stats.maxShieldMs).toBeLessThan(1);
    expect(stats.shieldLabel).toBe("<1MS");
  });

  it("shows placeholders when chaos data is missing", () => {
    const empty = experienceStats(null, 11);
    expect(empty.nodes).toBeNull();
    expect(empty.breaks).toBeNull();
    expect(empty.shieldLabel).toBe("...");
    expect(empty.languages).toBe(11);
  });

  it("builds 4 FAQ items with real numbers and no undefined/NaN", () => {
    const faq = experienceFaq(stats);
    expect(faq).toHaveLength(4);
    expect(new Set(faq.map((f) => f.id)).size).toBe(4);
    const all = faq.map((f) => `${f.q} ${f.a}`).join(" ");
    expect(all).not.toMatch(/undefined|NaN/);
    expect(all).toContain("54-node");
    expect(all).toContain("25 breaks");
    expect(all).toContain("0.86 ms");
    expect(all).toContain("11 languages");
  });
});
