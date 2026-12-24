import type { Verdict } from "../../../runner/types";

export function formatPct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function verdictClass(v: Verdict): string {
  return v.toLowerCase();
}

export function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

export function formatDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
