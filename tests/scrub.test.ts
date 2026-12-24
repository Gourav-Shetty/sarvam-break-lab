import { describe, it, expect } from "vitest";
import { assertPublicSafe, scrubRun } from "../runner/scrub";
import type { RunResult } from "../runner/types";

const secrets = { modelId: "secret-model-id", previewHost: "preview.example.test", apiKey: "sk-123" };

function sampleRunWithRequestIds(): RunResult {
  return {
    runId: "run1",
    startedAt: "2026-12-25T00:00:00.000Z",
    finishedAt: "2026-12-25T00:01:00.000Z",
    suiteVersion: "1.0.0",
    summary: { total: 1, pass: 1, warn: 0, fail: 0, byDimension: {} as never, latency: { p50: 1, p95: 1, max: 1 }, worstOffenders: [] },
    cases: [
      {
        caseId: "c1", title: "hello", dimension: "limits", verdict: "PASS", findings: [], status: 200, latencyMs: 100,
        warnings: [], requestId: "req_secret_1", humanVerdict: "confirmed", reviewedAt: "2026-12-25T00:02:00.000Z",
      },
    ],
  };
}

describe("scrub", () => {
  it("throws when the model id appears", () => expect(() => assertPublicSafe({ note: "uses secret-model-id" }, secrets)).toThrow());
  it("throws when the preview host appears", () => expect(() => assertPublicSafe({ url: "https://preview.example.test/x" }, secrets)).toThrow());
  it("throws when a requestId key is present", () => expect(() => assertPublicSafe({ requestId: "r1" }, secrets)).toThrow());
  it("passes clean data", () => expect(() => assertPublicSafe({ title: "Break Board", cases: [] }, secrets)).not.toThrow());
  it("scrubRun removes requestId but keeps humanVerdict", () => {
    const out = scrubRun(sampleRunWithRequestIds());
    expect(JSON.stringify(out)).not.toContain("requestId");
    expect(out.cases[0].humanVerdict).toBe("confirmed");
  });
});
