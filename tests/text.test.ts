import { describe, it, expect } from "vitest";
import { stripTags, normalizeWords, wordErrorRate, detectTagLeak } from "../runner/text";

describe("stripTags", () => {
  it("removes all 12 tags and keeps words", () => {
    expect(stripTags("<fear>Who's there? <happy>Oh, it's you! [LAUGH]</happy> Come in.")).toBe("Who's there? Oh, it's you! Come in.");
  });
  it("removes closing tags and unknown bracket tags", () => {
    expect(stripTags("<sad>Bye</sad> [YAWN] now")).toBe("Bye now");
  });
});
describe("wordErrorRate", () => {
  it("is 0 for identical text", () => expect(wordErrorRate("the last train home", "the last train home")).toBe(0));
  it("is 0.25 for one substitution in four words", () => expect(wordErrorRate("the last train home", "the last train house")).toBeCloseTo(0.25));
  it("handles Devanagari words", () => expect(wordErrorRate("आखिरी ट्रेन", "आखिरी ट्रेन")).toBe(0));
  it("expands contractions on both sides", () => {
    expect(wordErrorRate("Don't make a sound. They're right outside.", "Do not make a sound. They are right outside.")).toBe(0);
    expect(wordErrorRate("I can't believe it's really over.", "I cannot believe it is really over.")).toBe(0);
    expect(wordErrorRate("I'll do it tomorrow.", "I will do it tomorrow.")).toBe(0);
  });
  it("treats digits and number words as equal", () => {
    expect(wordErrorRate("Three days, and nothing!", "3 days, and nothing!")).toBe(0);
    expect(wordErrorRate("The train left at nine.", "The train left at 9.")).toBe(0);
  });
});
describe("detectTagLeak", () => {
  it("flags a spoken tag word", () => expect(detectTagLeak("happy you came back", ["<happy>"])).toEqual(["happy"]));
  it("flags a spoken sound tag", () => expect(detectTagLeak("I knew you would laugh", ["[LAUGH]"])).toEqual(["laugh"]));
  it("returns empty when no tag word is spoken", () => expect(detectTagLeak("you came back", ["<happy>", "[LAUGH]"])).toEqual([]));
});
