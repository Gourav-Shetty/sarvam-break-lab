export interface ProxyRequestMetric {
  at: string;
  status: number;
  rulesApplied: number;
  shieldMs: number;
  chunks: number;
  fallbacks: number;
}

export interface ProxyMetricsSummary {
  requests: number;
  ok: number;
  errors: number;
  rulesApplied: number;
  avgRulesPerRequest: number;
  shieldMsP50: number;
  shieldMsP95: number;
  chunks: number;
  fallbacks: number;
  last: ProxyRequestMetric[];
}

/** Nearest-rank percentile on a sorted numeric array (0 when empty). */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** In-memory telemetry for the local /v1/audio/speech proxy: counts, shield-time percentiles, recent requests. */
export class ProxyMetrics {
  private items: ProxyRequestMetric[] = [];

  constructor(private readonly max = 200) {}

  record(m: Omit<ProxyRequestMetric, "at"> & { at?: string }): void {
    this.items.push({ ...m, at: m.at ?? new Date().toISOString() });
    if (this.items.length > this.max) this.items.splice(0, this.items.length - this.max);
  }

  reset(): void {
    this.items = [];
  }

  summary(): ProxyMetricsSummary {
    const n = this.items.length;
    const shield = this.items.map((i) => i.shieldMs).sort((a, b) => a - b);
    const rulesApplied = this.items.reduce((s, i) => s + i.rulesApplied, 0);
    return {
      requests: n,
      ok: this.items.filter((i) => i.status >= 200 && i.status < 300).length,
      errors: this.items.filter((i) => i.status >= 400).length,
      rulesApplied,
      avgRulesPerRequest: n ? round2(rulesApplied / n) : 0,
      shieldMsP50: round2(percentile(shield, 50)),
      shieldMsP95: round2(percentile(shield, 95)),
      chunks: this.items.reduce((s, i) => s + i.chunks, 0),
      fallbacks: this.items.reduce((s, i) => s + i.fallbacks, 0),
      last: this.items.slice(-8).reverse(),
    };
  }
}
