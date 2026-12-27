import { describe, it, expect } from "vitest";
import { ProxyMetrics, percentile } from "../server/metrics";

describe("percentile", () => {
  it("uses nearest-rank and returns 0 for an empty list", () => {
    expect(percentile([], 50)).toBe(0);
    expect(percentile([10], 95)).toBe(10);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([1, 2, 3, 4], 95)).toBe(4);
    expect(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95)).toBe(95);
  });
});

describe("ProxyMetrics", () => {
  it("summarizes counts, rules, shield-time percentiles and recent requests", () => {
    const m = new ProxyMetrics();
    m.record({ status: 200, rulesApplied: 2, shieldMs: 0.4, chunks: 1, fallbacks: 0, at: "2026-12-27T10:00:00.000Z" });
    m.record({ status: 200, rulesApplied: 4, shieldMs: 0.2, chunks: 2, fallbacks: 1, at: "2026-12-27T10:00:01.000Z" });
    m.record({ status: 502, rulesApplied: 1, shieldMs: 0.6, chunks: 1, fallbacks: 1, at: "2026-12-27T10:00:02.000Z" });
    const s = m.summary();
    expect(s.requests).toBe(3);
    expect(s.ok).toBe(2);
    expect(s.errors).toBe(1);
    expect(s.rulesApplied).toBe(7);
    expect(s.avgRulesPerRequest).toBe(2.33);
    expect(s.shieldMsP50).toBe(0.4);
    expect(s.shieldMsP95).toBe(0.6);
    expect(s.chunks).toBe(4);
    expect(s.fallbacks).toBe(2);
    expect(s.last.map((x) => x.status)).toEqual([502, 200, 200]);
    expect(s.last[0].at).toBe("2026-12-27T10:00:02.000Z");
  });

  it("caps stored requests and resets cleanly", () => {
    const m = new ProxyMetrics(2);
    for (let i = 0; i < 5; i++) m.record({ status: 200, rulesApplied: i, shieldMs: i, chunks: 1, fallbacks: 0 });
    expect(m.summary().requests).toBe(2);
    expect(m.summary().rulesApplied).toBe(7);
    m.reset();
    expect(m.summary()).toMatchObject({ requests: 0, ok: 0, errors: 0, rulesApplied: 0, shieldMsP50: 0, shieldMsP95: 0, last: [] });
  });
});
