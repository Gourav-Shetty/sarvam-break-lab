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
  it("throws when the Voice Agents API key appears", () => {
    const withVoice = { ...secrets, voiceAgentsApiKey: "sk_samvaad_secret" };
    expect(() => assertPublicSafe({ transcript: "key sk_samvaad_secret" }, withVoice)).toThrow(/voiceAgentsApiKey/);
    expect(() => assertPublicSafe({ transcript: "clean" }, withVoice)).not.toThrow();
  });
  it("scrubRun removes requestId but keeps humanVerdict", () => {
    const out = scrubRun(sampleRunWithRequestIds());
    expect(JSON.stringify(out)).not.toContain("requestId");
    expect(out.cases[0].humanVerdict).toBe("confirmed");
  });
  it("throws on a snake_case request_id key", () => expect(() => assertPublicSafe({ request_id: "x" }, secrets)).toThrow());
  it("throws on an embedded request id inside a message", () => {
    expect(() => assertPublicSafe({ message: "failed: 20261224_50d0db14-65c4-41bb-9cc4-88269a1a17e7" }, secrets)).toThrow();
  });
  it("scrubRun redacts embedded request ids from finding messages", () => {
    const run = sampleRunWithRequestIds();
    run.cases[0].findings = [{ rule: "transport", severity: "FAIL", message: "bad: 20261224_50d0db14-65c4-41bb-9cc4-88269a1a17e7" }];
    const out = scrubRun(run);
    expect(JSON.stringify(out)).not.toContain("20261224_50d0db14");
    expect(out.cases[0].findings[0].message).toContain("[redacted-request-id]");
  });
});
