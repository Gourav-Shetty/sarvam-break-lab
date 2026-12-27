import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { shield, type ShieldRule } from "../../../runner/shield-core";
import type { AppliedRule } from "../../../runner/shield-core";
import type { ChaosPublic } from "./data";
import {
  HERO_SPECIMENS,
  buildDiff,
  heroLedger,
  labelForRule,
  selectHeroSpecimens,
  shieldReadout,
} from "./hero-data";

const root = resolve(__dirname, "../../..");
const realChaos = JSON.parse(readFileSync(resolve(root, "web/public/data/chaos.json"), "utf8")) as ChaosPublic;
const realRules = [
  ...(JSON.parse(readFileSync(resolve(root, "web/public/data/shield-rules.json"), "utf8")).rules as ShieldRule[]),
  ...(JSON.parse(readFileSync(resolve(root, "web/public/data/shield-auto-rules.json"), "utf8")).rules as ShieldRule[]),
];

function fakeChaos(partial: Partial<ChaosPublic>): ChaosPublic {
  return {
    runId: "test",
    startedAt: "",
    finishedAt: "",
    summary: { total: 0, breaks: 0, maxScore: 0, byGeneration: [] },
    nodes: [],
    immunized: [],
    ...partial,
  };
}

describe("hero specimens on real chaos.json", () => {
  const specimens = selectHeroSpecimens(realChaos);

  it("selects the three approved real specimens in order with honest tab names", () => {
    expect(HERO_SPECIMENS.map((s) => s.nodeId)).toEqual(["mut-g1-0", "mut-g2-28", "mut-g2-33"]);
    expect(specimens.map((s) => s.nodeId)).toEqual(["mut-g1-0", "mut-g2-28", "mut-g2-33"]);
    expect(specimens.map((s) => s.tab)).toEqual(["01 SSML + TAGS", "02 HINGLISH + RUPEE", "03 MARKDOWN + HTML"]);
  });

  it("uses the real raw node text and the real shielded text", () => {
    for (const s of specimens) {
      const node = realChaos.nodes.find((n) => n.id === s.nodeId);
      const im = realChaos.immunized.find((i) => i.nodeId === s.nodeId);
      expect(node).toBeTruthy();
      expect(im).toBeTruthy();
      expect(s.raw).toBe(node!.text);
      expect(s.shielded).toBe(im!.shielded);
      expect(s.before.transcript).toBe(im!.before.result.transcript);
      expect(s.after.transcript).toBe(im!.after.result.transcript);
      expect(s.before.peaks).toEqual(im!.before.peaks);
      expect(s.after.peaks).toEqual(im!.after.peaks);
      expect(s.before.leadingSilenceSec).toBe(im!.before.result.metrics?.leadingSilenceSec ?? 0);
      expect(s.after.durationSec).toBe(im!.after.result.metrics?.durationSec);
      expect(s.before.wer).toBe(im!.before.result.wer);
      expect(s.after.wer).toBe(im!.after.result.wer);
    }
  });

  it("points at six real MP3 files that exist on disk", () => {
    for (const s of specimens) {
      for (const file of [s.before.audioFile, s.after.audioFile]) {
        expect(file).toMatch(/^audio\/chaos\/immunized-mut-g[12]-\d+-(before|after)\.mp3$/);
        expect(existsSync(resolve(root, "web/public", file))).toBe(true);
      }
      expect(s.before.peaks).toHaveLength(60);
      expect(s.after.peaks).toHaveLength(60);
    }
  });

  it("records the real before/after WER and language", () => {
    const [a, b, c] = specimens;
    expect(a.before.wer).toBe(4);
    expect(a.after.wer).toBe(0);
    expect(b.before.wer).toBeCloseTo(3.75, 5);
    expect(b.after.wer).toBe(1);
    expect(c.before.wer).toBeCloseTo(5.833333333333333, 5);
    expect(c.after.wer).toBe(0);
    expect(b.after.lang).toBe("hi-IN");
    expect(b.after.transcript).toMatch(/[\u0900-\u097F]/);
  });

  it("the live shield reproduces every shielded text and applied rule list", () => {
    for (const s of specimens) {
      const im = realChaos.immunized.find((i) => i.nodeId === s.nodeId)!;
      const res = shield(s.raw, realRules);
      expect(res.text).toBe(s.shielded);
      expect(res.applied.map((a) => a.ruleId)).toEqual(im.applied.map((a) => a.ruleId));
    }
  });
});

describe("heroLedger", () => {
  it("reads traps, breaks, languages and the slowest shield pass from the run", () => {
    const ledger = heroLedger(realChaos, 11);
    expect(ledger.traps).toBe(54);
    expect(ledger.breaks).toBe(25);
    expect(ledger.languages).toBe(11);
    expect(ledger.runtimeLabel).toBe("<1MS");
    expect(ledger.runtimeMaxMs).toBeCloseTo(0.862137, 4);
  });

  it("formats runtimes of one millisecond or more with one decimal", () => {
    const chaos = fakeChaos({ immunized: [{ elapsedMs: 0.4 }, { elapsedMs: 2.5 }] as ChaosPublic["immunized"] });
    const ledger = heroLedger(chaos, 11);
    expect(ledger.runtimeMaxMs).toBe(2.5);
    expect(ledger.runtimeLabel).toBe("2.5MS");
  });

  it("returns null metrics when data is missing instead of inventing numbers", () => {
    expect(heroLedger(null, 11)).toEqual({ traps: null, breaks: null, languages: 11, runtimeLabel: null, runtimeMaxMs: null });
    const empty = heroLedger(fakeChaos({}), 11);
    expect(empty.traps).toBe(0);
    expect(empty.runtimeLabel).toBeNull();
    expect(heroLedger(undefined, 11).traps).toBeNull();
  });
});

describe("shieldReadout", () => {
  it("formats a measured latency without hardcoding it", () => {
    expect(shieldReadout(0.384)).toBe("0.38ms · 0 LLM calls · REST-ready");
    expect(shieldReadout(1.2)).toBe("1.20ms · 0 LLM calls · REST-ready");
  });

  it("shows a placeholder while no measurement exists", () => {
    expect(shieldReadout(null).startsWith("…")).toBe(true);
    expect(shieldReadout(Number.NaN).startsWith("…")).toBe(true);
  });
});

describe("selectHeroSpecimens edge cases", () => {
  it("returns nothing for missing data and skips missing node ids", () => {
    expect(selectHeroSpecimens(null)).toEqual([]);
    expect(selectHeroSpecimens(undefined)).toEqual([]);
    expect(selectHeroSpecimens(fakeChaos({}))).toEqual([]);
    const only = selectHeroSpecimens(realChaos, [{ nodeId: "mut-g1-0", tab: "T", trap: "x" }, { nodeId: "missing", tab: "M", trap: "y" }]);
    expect(only.map((s) => s.nodeId)).toEqual(["mut-g1-0"]);
  });

  it("falls back to the first applied before-text when the node is missing", () => {
    const im = realChaos.immunized.find((i) => i.nodeId === "mut-g1-0")!;
    const chaos = fakeChaos({ immunized: [im] });
    const [s] = selectHeroSpecimens(chaos, [{ nodeId: "mut-g1-0", tab: "T", trap: "x" }]);
    expect(s.raw).toBe(im.applied[0].before);
  });
});

describe("buildDiff", () => {
  const applied = (ruleId: string, before: string, after: string): AppliedRule => ({ ruleId, description: "", before, after });

  it("preserves the text exactly in both views for all three real specimens", () => {
    for (const s of selectHeroSpecimens(realChaos)) {
      const im = realChaos.immunized.find((i) => i.nodeId === s.nodeId)!;
      const diff = buildDiff(s.raw, s.shielded, im.applied);
      expect(diff.parts.map((p) => p.raw).join("")).toBe(s.raw);
      expect(diff.parts.map((p) => p.clean).join("")).toBe(s.shielded);
      expect(diff.parts.some((p) => p.kind === "trap" && p.ruleIds.length === 0)).toBe(false);
      expect(diff.labels.length).toBeGreaterThan(0);
    }
  });

  it("maps real traps to real rule labels", () => {
    const get = (id: string) => {
      const im = realChaos.immunized.find((i) => i.nodeId === id)!;
      const node = realChaos.nodes.find((n) => n.id === id)!;
      return buildDiff(node.text, im.shielded, im.applied);
    };
    expect(get("mut-g1-0").labels).toEqual(["SPOKEN LITERALLY"]);
    expect(get("mut-g1-0").parts.find((p) => p.kind === "trap")?.annotation).toBe("SPOKEN LITERALLY");
    expect(get("mut-g2-28").labels).toEqual(["SPOKEN LITERALLY", "DIGIT DRIFT"]);
    expect(get("mut-g2-33").labels).toEqual(["MARKUP LEAK", "TAG LEAK"]);
    const rs = get("mut-g2-28").parts.find((p) => p.kind === "trap" && p.raw.includes("Rs 500"));
    expect(rs?.clean).toContain("five hundred rupees");
    expect(rs?.annotation).toBe("DIGIT DRIFT");
  });

  it("puts only one annotation on the first trap of a nearby group", () => {
    const raw = "**Listen** to _me_ now";
    const clean = "Listen to me now";
    const diff = buildDiff(raw, clean, [
      applied("markdown-bold", raw, "Listen** to _me_ now"),
      applied("markdown-italic-underscore", "Listen** to _me_ now", "Listen** to me now"),
    ]);
    const traps = diff.parts.filter((p) => p.kind === "trap");
    expect(traps.length).toBeGreaterThanOrEqual(2);
    expect(traps[0].annotation).toBe("MARKUP LEAK");
    expect(traps.slice(1).every((t) => t.annotation === null)).toBe(true);
    expect(diff.labels).toEqual(["MARKUP LEAK"]);
  });

  it("starts a new annotation group when traps are far apart", () => {
    const filler = "x".repeat(40);
    const raw = `**a** ${filler} _b_`;
    const clean = `a ${filler} b`;
    const diff = buildDiff(raw, clean, [
      applied("markdown-bold", raw, `a ${filler} _b_`),
      applied("markdown-italic-underscore", `a ${filler} _b_`, clean),
    ]);
    const annotated = diff.parts.filter((p) => p.kind === "trap" && p.annotation);
    expect(annotated.map((p) => p.annotation)).toEqual(["MARKUP LEAK", "MARKUP LEAK"]);
  });

  it("handles whitespace-only hunks and unmapped hunks honestly", () => {
    const ws = buildDiff("a  b", "a b", [applied("collapse-spaces", "a  b", "a b")]);
    const wsTrap = ws.parts.find((p) => p.kind === "trap");
    expect(wsTrap?.ruleIds).toEqual(["collapse-spaces"]);
    expect(wsTrap?.annotation).toBe("EXTRA SPACES");

    const unknown = buildDiff("x foo y", "x bar y", []);
    const trap = unknown.parts.find((p) => p.kind === "trap");
    expect(trap?.ruleIds).toEqual([]);
    expect(trap?.annotation).toBe("TRAP");
    expect(unknown.labels).toEqual(["TRAP"]);
  });

  it("keeps bracketed sound tokens out of the literal replace hunks", () => {
    const raw = "hello [SIGH]Rs 500 wait";
    const clean = "hello [SIGH]five hundred rupees wait";
    const diff = buildDiff(raw, clean, [applied("inr-amounts", raw, clean)]);
    const trap = diff.parts.find((p) => p.kind === "trap");
    expect(trap?.raw).toBe("Rs 500 ");
    expect(trap?.clean).toBe("five hundred rupees ");
    expect(diff.parts.map((p) => p.raw).join("")).toBe(raw);
    expect(diff.parts.map((p) => p.clean).join("")).toBe(clean);
  });

  it("has a label for every known shield rule and a TRAP fallback", () => {
    for (const id of [
      "strip-escaped-quotes",
      "ssml-break",
      "strip-html",
      "markdown-bold",
      "markdown-italic-star",
      "markdown-italic-underscore",
      "inr-amounts",
      "strip-urls",
      "strip-emoji",
      "strip-stray-angles",
      "closed-sound-tag",
      "strip-unknown-bracket-tags",
      "devanagari-tags",
      "phonetic-map",
      "collapse-spaces",
    ]) {
      expect(labelForRule(id)).not.toBe("TRAP");
    }
    expect(labelForRule("something-new")).toBe("TRAP");
  });
});
