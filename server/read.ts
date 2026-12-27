import { createHash } from "node:crypto";

export interface ReadLanguage {
  code: string;
  label: string;
  native: string;
  voice: string;
}

/** Languages offered by the consumer app; voices match the proven multilingual run. */
export const READ_LANGUAGES: ReadLanguage[] = [
  { code: "en-IN", label: "English", native: "English", voice: "aparna_en_companion" },
  { code: "hi-IN", label: "Hindi", native: "हिंदी", voice: "roopa_hi_companion" },
  { code: "bn-IN", label: "Bengali", native: "বাংলা", voice: "bimal_bn_suspense" },
  { code: "ta-IN", label: "Tamil", native: "தமிழ்", voice: "gokul_ta_narration" },
  { code: "te-IN", label: "Telugu", native: "తెలుగు", voice: "kavitha_te_narration" },
  { code: "gu-IN", label: "Gujarati", native: "ગુજરાતી", voice: "roopa_hi_companion" },
  { code: "kn-IN", label: "Kannada", native: "ಕನ್ನಡ", voice: "suchitra_kn_narration" },
  { code: "ml-IN", label: "Malayalam", native: "മലയാളം", voice: "roopa_hi_companion" },
  { code: "mr-IN", label: "Marathi", native: "मराठी", voice: "mrunal_mr_narration" },
  { code: "pa-IN", label: "Punjabi", native: "ਪੰਜਾਬੀ", voice: "harpreet_pa_narration" },
  { code: "od-IN", label: "Odia", native: "ଓଡ଼ିଆ", voice: "roopa_hi_companion" },
];

export const READ_MODES = ["everyday", "story", "study", "dev"] as const;
export type ReadMode = (typeof READ_MODES)[number];

export function findLanguage(code: unknown): ReadLanguage {
  return READ_LANGUAGES.find((l) => l.code === code) ?? READ_LANGUAGES[0];
}

export interface ReadLimits {
  perIpPerHour: number;
  globalPerDay: number;
}

export type LimitResult =
  | { ok: true }
  | { ok: false; reason: "ip" | "global"; retryAfterSec: number };

/** In-memory sliding-window limiter: per-IP per hour + a global daily cap (UTC day). */
export class ReadLimiter {
  private ipHits = new Map<string, number[]>();
  private day = "";
  private dayCount = 0;

  constructor(private readonly limits: ReadLimits, private readonly now: () => number = Date.now) {}

  private utcDay(t: number): string {
    return new Date(t).toISOString().slice(0, 10);
  }

  /** Checks and records one request if allowed. */
  take(ip: string): LimitResult {
    const t = this.now();
    const hourAgo = t - 3600_000;
    const hits = (this.ipHits.get(ip) ?? []).filter((x) => x > hourAgo);
    if (hits.length >= this.limits.perIpPerHour) {
      this.ipHits.set(ip, hits);
      const retryAfterSec = Math.max(1, Math.ceil((hits[0] + 3600_000 - t) / 1000));
      return { ok: false, reason: "ip", retryAfterSec };
    }
    const today = this.utcDay(t);
    if (today !== this.day) {
      this.day = today;
      this.dayCount = 0;
    }
    if (this.dayCount >= this.limits.globalPerDay) {
      const nextMidnight = Date.parse(`${today}T00:00:00.000Z`) + 86_400_000;
      return { ok: false, reason: "global", retryAfterSec: Math.max(1, Math.ceil((nextMidnight - t) / 1000)) };
    }
    hits.push(t);
    this.ipHits.set(ip, hits);
    this.dayCount += 1;
    return { ok: true };
  }

  /** Current usage snapshot (for tests / diagnostics). */
  snapshot(): { ips: number; dayCount: number } {
    return { ips: this.ipHits.size, dayCount: this.dayCount };
  }
}

export interface ReadCacheEntry {
  audio: Buffer;
  mime: string;
  cleaned: string;
  fixes: string[];
  applied: string[];
  shieldMs: number;
  chunks: number;
  language: string;
  voice: string;
  createdAt: number;
}

/** Small in-memory LRU-ish cache keyed by cleaned text + language + voice. */
export class ReadCache {
  private map = new Map<string, ReadCacheEntry>();

  constructor(private readonly max = 200, private readonly ttlMs = 24 * 3600_000, private readonly now: () => number = Date.now) {}

  get(key: string): ReadCacheEntry | null {
    const hit = this.map.get(key);
    if (!hit) return null;
    if (this.now() - hit.createdAt > this.ttlMs) {
      this.map.delete(key);
      return null;
    }
    return hit;
  }

  set(key: string, entry: ReadCacheEntry): void {
    if (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, entry);
  }

  size(): number {
    return this.map.size;
  }
}

export function readCacheKey(shieldedText: string, language: string, voice: string): string {
  return createHash("sha256").update(`${shieldedText}|${language}|${voice}`).digest("hex");
}
