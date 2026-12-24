import { describe, it, expect } from "vitest";
import { buildFeedbackReport } from "../runner/report";
import type { RunResult } from "../runner/types";

function sampleRun(): RunResult {
  return {
    runId: "run1",
    startedAt: "2026-12-25T00:00:00.000Z",
    finishedAt: "2026-12-25T00:01:00.000Z",
    suiteVersion: "1.0.0",
    summary: {
      total: 2, pass: 1, warn: 0, fail: 1,
      byDimension: { "tag-adherence": { total: 1, pass: 0, warn: 0, fail: 1 }, limits: { total: 1, pass: 1, warn: 0, fail: 0 } } as never,
      latency: { p50: 100, p95: 200, max: 200 },
      worstOffenders: ["tag-whisper"],
    },
    cases: [
      { caseId: "tag-whisper", title: "Whisper", dimension: "tag-adherence", verdict: "FAIL", findings: [{ rule: "word-drop", severity: "FAIL", message: "WER 0.33 > 0.25" }], status: 200, latencyMs: 200, warnings: [], requestId: "req_abc", transcript: "came back", tags: undefined },
      { caseId: "settings-pace-slow", title: "Pace 0.5", dimension: "settings", verdict: "PASS", findings: [], status: 200, latencyMs: 100, warnings: [], requestId: "req_def" },
    ],
  };
}

describe("buildFeedbackReport", () => {
  it("includes the paste-ready block, per-dimension findings and top failures with request ids", () => {
    const { markdown, json } = buildFeedbackReport(sampleRun(), { name: "Gourav", project: "Sarvam Break Lab" });
    expect(markdown).toContain("Full Name");
    expect(markdown).toContain("What we tested");
    expect(markdown).toContain("What broke");
    expect(markdown).toContain("What we'd fix first");
    expect(markdown).toContain("req_abc");
    expect(JSON.stringify(json)).toContain("requestId");
  });
});
