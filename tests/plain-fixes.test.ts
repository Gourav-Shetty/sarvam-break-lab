import { describe, it, expect } from "vitest";
import { plainFix, plainFixes, PLAIN_FIXES } from "../runner/plain-fixes";

describe("plain fixes", () => {
  it("maps known rule ids to plain language and never leaks the raw id", () => {
    expect(plainFix("ssml-break")).toBe("Turned a pause tag into a natural pause");
    expect(plainFix("inr-amounts")).toBe("Read rupee amounts in Indian words");
    expect(plainFix("markdown-bold")).toBe("Removed **bold** marks");
    for (const id of Object.keys(PLAIN_FIXES)) {
      expect(plainFix(id)).not.toContain(id);
    }
  });

  it("falls back to a generic line for unknown ids", () => {
    expect(plainFix("some-new-rule")).toBe("Cleaned the text");
  });

  it("de-duplicates fixes in order", () => {
    const out = plainFixes([
      { ruleId: "ssml-break" },
      { ruleId: "markdown-bold" },
      { ruleId: "ssml-break" },
      { ruleId: "strip-emoji" },
    ]);
    expect(out).toEqual([
      "Turned a pause tag into a natural pause",
      "Removed **bold** marks",
      "Removed emoji",
    ]);
  });
});
