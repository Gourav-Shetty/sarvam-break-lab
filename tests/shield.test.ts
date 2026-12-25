import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  shield,
  splitForTts,
  loadRules,
  loadAllRules,
  appendRule,
  validateRule,
  checkGoldenSet,
  indianNumberWords,
  validTagCounts,
} from "../runner/shield";

const rules = loadRules("data/shield-rules.json").rules;
const run = (text: string) => shield(text, rules);

describe("shield", () => {
  it("turns SSML <break> into a punctuation pause", () => {
    const r = run('<break time="1s"/>Wait for it.');
    expect(r.text).toBe("... Wait for it.");
    expect(r.applied.map((a) => a.ruleId)).toContain("ssml-break");
  });
  it("strips Markdown bold and italic markers", () => {
    expect(run("**Listen** to me. _Please_.").text).toBe("Listen to me. Please.");
  });
  it("removes invalid closed sound tags and unknown bracket tags", () => {
    expect(run("[/LAUGH] That was close.").text).toBe("That was close.");
    expect(run("[YAWN] I should really get some sleep.").text).toBe("I should really get some sleep.");
  });
  it("maps Devanagari tags to the supported English tags", () => {
    expect(run("<खुश>आप आ गए!").text).toBe("<happy>आप आ गए!");
  });
  it("keeps the 12 valid tags untouched", () => {
    const text = "<fear>Who's there? <happy>Oh, it's you! [LAUGH]</happy> Come in.";
    const r = run(text);
    expect(r.text).toBe(text);
    expect(r.applied).toEqual([]);
  });
  it("removes stray angle brackets but keeps valid tags", () => {
    expect(run("Hello < world > <happy>ok</happy>").text).toBe("Hello world <happy>ok</happy>");
  });
  it("verbalizes INR amounts in Indian numbering", () => {
    expect(run("The total is ₹1,50,000/-, payable today.").text).toBe("The total is one lakh fifty thousand rupees, payable today.");
    expect(run("Rs. 2,50,00,000 due").text).toBe("two crore fifty lakh rupees due");
    expect(run("Only ₹99").text).toBe("Only ninety nine rupees");
  });
  it("respells phonetic-map words and strips URLs and emoji", () => {
    expect(run("SQL on Koramangala").text).toBe("sequel on Koramangala");
    expect(run("Visit https://sarvam.ai for details.").text).toBe("Visit for details.");
    expect(run("I love this! 🎉🚀✨").text).toBe("I love this!");
  });
  it("runs in well under 10ms and records applied rules", () => {
    const r = run('<break time="1s"/>**Listen** to ₹1,50,000 on SQL.');
    expect(r.elapsedMs).toBeLessThan(10);
    expect(r.applied.length).toBeGreaterThanOrEqual(4);
  });
  it("indianNumberWords handles lakh and crore", () => {
    expect(indianNumberWords(150000)).toBe("one lakh fifty thousand");
    expect(indianNumberWords(100000)).toBe("one lakh");
    expect(indianNumberWords(25000000)).toBe("two crore fifty lakh");
    expect(indianNumberWords(0)).toBe("zero");
  });
});

describe("chunking", () => {
  it("returns one chunk for short text", () => {
    expect(splitForTts("Hello there.", 500)).toEqual(["Hello there."]);
  });
  it("closes and reopens an open emotion tag across a split", () => {
    const text = "<happy>" + "This is a sentence that keeps going. ".repeat(20) + "</happy>";
    const chunks = splitForTts(text, 500);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(500);
    expect(chunks[0].endsWith("</happy>")).toBe(true);
    expect(chunks[1].startsWith("<happy>")).toBe(true);
    expect(chunks[chunks.length - 1].endsWith("</happy>")).toBe(true);
  });
  it("splits after INR verbalization pushes a 430-char text over 500", () => {
    const text = "The total is ₹1,45,678. ".repeat(20).trim();
    expect(text.length).toBeLessThan(500);
    const r = run(text);
    expect(r.text.length).toBeGreaterThan(500);
    expect(r.chunks.length).toBeGreaterThan(1);
    for (const c of r.chunks) expect(c.length).toBeLessThanOrEqual(500);
  });
  it("keeps valid tags balanced in every chunk", () => {
    const text = "<fear>" + "Something is moving behind the door. ".repeat(18) + "</fear>";
    const chunks = splitForTts(text, 500);
    for (const c of chunks) {
      const counts = validTagCounts(c);
      expect(counts["<fear>"] ?? 0).toBe(counts["</fear>"] ?? 0);
    }
  });
});

describe("rules", () => {
  it("validates rule shapes", () => {
    expect(validateRule({ id: "x", type: "regex_replace", pattern: "(", replacement: "" })).not.toEqual([]);
    expect(validateRule({ id: "x", type: "regex_replace", pattern: "a", flags: "z", replacement: "" })).not.toEqual([]);
    expect(validateRule({ id: "x", type: "nope" })).not.toEqual([]);
    expect(validateRule({ id: "x", type: "verbalize_inr" })).toEqual([]);
    expect(validateRule({ id: "x", type: "strip_stray_angles" })).toEqual([]);
  });
  it("rejects ReDoS-prone patterns and accepts safe groups", () => {
    for (const pattern of ["(a+)+$", "(a*)*", "(a{1,5})+", "a++"]) {
      expect(validateRule({ id: "x", type: "regex_replace", pattern, replacement: "" }), pattern).not.toEqual([]);
    }
    expect(validateRule({ id: "x", type: "regex_replace", pattern: "(?:ab)+", replacement: "" })).toEqual([]);
  });
  it("golden set rejects a rule that changes clean text and accepts a safe one", () => {
    const bad = { id: "bad", type: "regex_replace" as const, pattern: "train", flags: "g", replacement: "bus" };
    expect(checkGoldenSet(bad, []).ok).toBe(false);
    const good = { id: "good", type: "phonetic_map" as const, map: { Koramangala: "Kora man gala" } };
    expect(checkGoldenSet(good, []).ok).toBe(true);
  });
  it("appendRule persists to the auto file and loadAllRules merges baseline + auto", () => {
    const dir = mkdtempSync(join(tmpdir(), "sbl-shield-"));
    const autoPath = join(dir, "auto.json");
    appendRule(autoPath, { id: "auto-1", type: "phonetic_map", map: { Koramangala: "Kora man gala" }, description: "test" });
    const file = JSON.parse(readFileSync(autoPath, "utf8"));
    expect(file.rules).toHaveLength(1);
    const all = loadAllRules("data/shield-rules.json", autoPath);
    expect(all.length).toBe(rules.length + 1);
    expect(shield("Koramangala", all).text).toBe("Kora man gala");
  });
});
