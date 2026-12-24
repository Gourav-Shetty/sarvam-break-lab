import { describe, it, expect } from "vitest";
import { SUITE, SUITE_VERSION, validateSuite } from "../runner/suite";
import { TAGS, stripTags } from "../runner/text";

describe("suite", () => {
  it("has 55-70 cases with unique ids", () => {
    expect(SUITE.length).toBeGreaterThanOrEqual(55);
    expect(SUITE.length).toBeLessThanOrEqual(70);
    expect(new Set(SUITE.map((c) => c.id)).size).toBe(SUITE.length);
  });
  it("covers all six dimensions and all 12 tags", () => {
    expect(new Set(SUITE.map((c) => c.dimension))).toEqual(
      new Set(["tag-adherence", "tag-mechanics", "languages", "limits", "voices", "settings"]),
    );
    const tagCases = SUITE.filter((c) => c.dimension === "tag-adherence");
    expect(tagCases.map((c) => c.tags?.[0]).sort()).toEqual([...TAGS].sort());
  });
  it("tag-adherence prompts never contain the tag word", () => {
    for (const c of SUITE.filter((c) => c.dimension === "tag-adherence")) {
      const word = c.tags![0].replace(/[<>\[\]]/g, "").toLowerCase();
      expect(stripTags(c.text).toLowerCase()).not.toContain(word);
    }
  });
  it("has exact boundary cases 499/500/501 and expected 400s", () => {
    const byId = Object.fromEntries(SUITE.map((c) => [c.id, c]));
    expect(byId["limits-499"].text.length).toBe(499);
    expect(byId["limits-500"].text.length).toBe(500);
    expect(byId["limits-501"].text.length).toBe(501);
    expect(byId["limits-501"].expect?.status).toBe(400);
    expect(byId["tag-tags-only"].expect?.status).toBe(400);
  });
  it("skips WER for cross-script and segmentation-noisy language cases", () => {
    const byId = Object.fromEntries(SUITE.map((c) => [c.id, c]));
    for (const id of ["lang-hinglish", "lang-te", "lang-pa", "lang-en-place", "lang-hi-romanised"]) {
      expect(byId[id].skipWer, id).toBe(true);
    }
  });
  it("passes validateSuite", () => expect(validateSuite(SUITE)).toEqual([]));
  it("exports a version string", () => expect(SUITE_VERSION).toMatch(/^\d+\.\d+\.\d+$/));
});
