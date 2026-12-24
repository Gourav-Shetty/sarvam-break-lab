import { describe, it, expect } from "vitest";
import { formatPct, verdictClass, formatMs } from "./format";

describe("format", () => {
  it("formats a ratio as a rounded percentage", () => {
    expect(formatPct(0.823)).toBe("82%");
    expect(formatPct(0)).toBe("0%");
    expect(formatPct(1)).toBe("100%");
  });
  it("maps verdicts to css classes", () => {
    expect(verdictClass("FAIL")).toBe("fail");
    expect(verdictClass("WARN")).toBe("warn");
    expect(verdictClass("PASS")).toBe("pass");
  });
  it("formats milliseconds as ms or seconds", () => {
    expect(formatMs(650)).toBe("650ms");
    expect(formatMs(1500)).toBe("1.5s");
  });
});
