import type { ChaosNodePublic } from "../lib/data";

export type Severity = "critical" | "high" | "medium" | "low" | "informational";

export const SEVERITY_ORDER: readonly Severity[] = [
  "critical",
  "high",
  "medium",
  "low",
  "informational",
];

const SEVERITY_META: Record<
  Severity,
  { label: string; accent: string; tint: string; text: string }
> = {
  critical: {
    label: "Critical",
    accent: "var(--sev-critical, #b91c1c)",
    tint: "rgba(185, 28, 28, 0.12)",
    text: "#fca5a5",
  },
  high: {
    label: "High",
    accent: "var(--sev-high, #ef4444)",
    tint: "rgba(239, 68, 68, 0.11)",
    text: "#f87171",
  },
  medium: {
    label: "Medium",
    accent: "var(--sev-medium, #f59e0b)",
    tint: "rgba(245, 158, 11, 0.11)",
    text: "#fbbf24",
  },
  low: {
    label: "Low",
    accent: "var(--sev-low, #10b981)",
    tint: "rgba(16, 185, 129, 0.11)",
    text: "#6ee7b7",
  },
  informational: {
    label: "Informational",
    accent: "var(--sev-info, #3b82f6)",
    tint: "rgba(59, 130, 246, 0.11)",
    text: "#93c5fd",
  },
};

export function nodeSeverity(node: ChaosNodePublic): Severity {
  const sev = node.triage?.severity;
  if (typeof sev === "number") {
    if (sev >= 4) return "critical";
    if (sev === 3) return "high";
    if (sev === 2) return "medium";
    if (sev === 1) return "low";
    return "informational";
  }
  if (node.score >= 60) return "critical";
  if (node.score >= 45) return "high";
  if (node.score >= 35) return "medium";
  if (node.score >= 15) return "low";
  return "informational";
}

export function SeverityCards({
  nodes,
  active,
  onToggle,
}: {
  nodes: ChaosNodePublic[];
  active: Severity | null;
  onToggle: (s: Severity | null) => void;
}) {
  const counts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    informational: 0,
  };
  for (const n of nodes) {
    if (n.score >= 35) {
      counts[nodeSeverity(n)] += 1;
    }
  }

  const handleClick = (s: Severity) => {
    const next = active === s ? null : s;
    onToggle(next);
    if (next) {
      document.getElementById("attack-tree")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="sev-grid" role="group" aria-label="Filter attack tree by severity">
      {SEVERITY_ORDER.map((s) => {
        const meta = SEVERITY_META[s];
        const count = counts[s];
        const hasIssues = count > 0;
        const isActive = active === s;
        const isDimmed = active !== null && !isActive;

        return (
          <button
            key={s}
            type="button"
            className={`sev-card ${hasIssues ? "has-issues" : "empty"} ${isActive ? "active" : ""} ${isDimmed ? "dimmed" : ""}`}
            style={{
              background: hasIssues ? meta.tint : "transparent",
              ["--sev-accent" as string]: hasIssues ? meta.accent : "rgba(143, 149, 163, 0.35)",
              ["--sev-text" as string]: hasIssues ? meta.text : "var(--muted)",
            }}
            aria-pressed={isActive}
            title={isActive ? "Click to clear filter" : `Click to filter ${meta.label} breaks`}
            onClick={() => handleClick(s)}
          >
            <span className="sev-accent" aria-hidden="true" />
            <span className="sev-title">{meta.label}</span>
            <span className="sev-count">{count}</span>
            <span className="sev-label">{count === 1 ? "Vulnerability" : "Vulnerabilities"}</span>
          </button>
        );
      })}
    </div>
  );
}
