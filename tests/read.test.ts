import { describe, it, expect } from "vitest";
import { ReadLimiter, ReadCache, readCacheKey, findLanguage, READ_LANGUAGES, READ_MODES } from "../server/read";

describe("read languages", () => {
  it("offers English + 10 Indian languages with unique codes and voices", () => {
    expect(READ_LANGUAGES).toHaveLength(11);
    expect(new Set(READ_LANGUAGES.map((l) => l.code)).size).toBe(11);
    expect(READ_LANGUAGES.map((l) => l.code)).toEqual(
      expect.arrayContaining(["en-IN", "hi-IN", "bn-IN", "ta-IN", "te-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "pa-IN", "od-IN"]),
    );
    expect(findLanguage("hi-IN").voice).toBe("roopa_hi_companion");
    expect(findLanguage("nope").code).toBe("en-IN");
    expect(READ_MODES).toEqual(["everyday", "story", "study", "dev"]);
  });
});

describe("ReadLimiter", () => {
  it("enforces the per-IP hourly window and recovers after an hour", () => {
    let t = 1_000_000;
    const lim = new ReadLimiter({ perIpPerHour: 2, globalPerDay: 100 }, () => t);
    expect(lim.take("1.1.1.1").ok).toBe(true);
    expect(lim.take("1.1.1.1").ok).toBe(true);
    const blocked = lim.take("1.1.1.1");
    expect(blocked).toMatchObject({ ok: false, reason: "ip" });
    if (!blocked.ok) expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(lim.take("2.2.2.2").ok).toBe(true);
    t += 3600_001;
    expect(lim.take("1.1.1.1").ok).toBe(true);
  });

  it("enforces the global daily cap and resets on the next UTC day", () => {
    let t = Date.parse("2026-12-28T10:00:00.000Z");
    const lim = new ReadLimiter({ perIpPerHour: 100, globalPerDay: 2 }, () => t);
    expect(lim.take("a").ok).toBe(true);
    expect(lim.take("b").ok).toBe(true);
    const blocked = lim.take("c");
    expect(blocked).toMatchObject({ ok: false, reason: "global" });
    if (!blocked.ok) expect(blocked.retryAfterSec).toBeGreaterThan(0);
    t = Date.parse("2026-12-29T00:00:01.000Z");
    expect(lim.take("c").ok).toBe(true);
  });
});

describe("ReadCache", () => {
  it("stores, expires and evicts entries", () => {
    let t = 0;
    const cache = new ReadCache(2, 1000, () => t);
    const entry = { audio: Buffer.from("x"), mime: "audio/mpeg", cleaned: "x", fixes: [], applied: [], shieldMs: 0.1, chunks: 1, language: "en-IN", voice: "v", createdAt: 0 };
    cache.set("a", entry);
    cache.set("b", entry);
    expect(cache.get("a")).not.toBeNull();
    cache.set("c", entry);
    expect(cache.size()).toBe(2);
    expect(cache.get("a")).toBeNull();
    t = 2000;
    expect(cache.get("b")).toBeNull();
  });

  it("keys by cleaned text, language and voice", () => {
    expect(readCacheKey("hello", "en-IN", "v1")).toBe(readCacheKey("hello", "en-IN", "v1"));
    expect(readCacheKey("hello", "en-IN", "v1")).not.toBe(readCacheKey("hello", "hi-IN", "v1"));
    expect(readCacheKey("hello", "en-IN", "v1")).not.toBe(readCacheKey("hello!", "en-IN", "v1"));
  });
});
