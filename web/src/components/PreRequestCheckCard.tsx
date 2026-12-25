import type { AppliedRule, ShieldRule } from "../../../runner/shield-core";

function isShieldRule(rule: ShieldRule | AppliedRule | null): rule is ShieldRule {
  return Boolean(rule && "type" in rule);
}

function ruleTitle(rule: ShieldRule | AppliedRule | null): string {
  if (!rule) return "Deterministic Shield";
  if (isShieldRule(rule)) {
    if (rule.type === "regex_replace") return `Regex Match (${rule.id})`;
    if (rule.type === "phonetic_map") return `Phonetic Map (${rule.id})`;
    if (rule.type === "verbalize_inr") return `INR Verbalizer (${rule.id})`;
    return `Stray Angles (${rule.id})`;
  }
  return rule.ruleId;
}

function ruleChip(rule: ShieldRule | AppliedRule | null): string {
  if (!rule) return "deterministic preflight";
  if (isShieldRule(rule)) {
    if (rule.type === "regex_replace") return `/${rule.pattern}/`;
    if (rule.type === "phonetic_map") {
      const pairs = Object.entries(rule.map ?? {}).slice(0, 2);
      if (pairs.length === 0) return "phonetic: (empty)";
      return `phonetic: ${pairs.map(([k, v]) => `${k} ↔ ${v}`).join(", ")}`;
    }
    if (rule.type === "verbalize_inr") return "₹ verbalizer";
    return "stray angles";
  }
  return `${rule.ruleId}: ${rule.before.slice(0, 28)} → ${rule.after.slice(0, 28)}`;
}

function ruleDescription(rule: ShieldRule | AppliedRule | null): string {
  if (!rule) return "Runs deterministic preflight checks before text reaches the TTS API.";
  return rule.description || "Transforms unsafe markup or tokens before synthesis.";
}

export function PreRequestCheckCard({
  rule,
  enabled,
  onToggle,
  latencyMs,
  fallback = "baseline shield",
  tier = "BASIC",
}: {
  rule: ShieldRule | AppliedRule | null;
  enabled: boolean;
  onToggle: () => void;
  latencyMs: number;
  fallback?: string;
  tier?: "BASIC" | "PRO";
}) {
  const title = ruleTitle(rule);
  const chip = ruleChip(rule);
  const desc = ruleDescription(rule);

  return (
    <div className={`pk-card ${enabled ? "on" : "off"}`}>
      <div className="pk-card-head">
        <span className="pk-icon" aria-hidden="true">⚡</span>
        <div className="pk-title">
          <strong>Pre-Request Check · {title}</strong>
          <span className="pk-badge">{tier}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={`Toggle ${title}`}
          onClick={onToggle}
          className="pk-switch"
        >
          <span className="pk-thumb" aria-hidden="true" />
        </button>
      </div>
      <p className="pk-desc">{desc}</p>
      <div className="pk-grid">
        <div className="pk-cell">
          <span className="pk-label">Active rule</span>
          <code className="pk-rule">{chip}</code>
        </div>
        <div className="pk-cell">
          <span className="pk-label">Latency overhead</span>
          <span className="pk-latency">{latencyMs.toFixed(1)} ms</span>
        </div>
      </div>
      <div className="pk-foot">
        <span>On fail → {enabled ? "446 deny" : "246 log"}</span>
        <span> · Fallback → {fallback}</span>
      </div>
    </div>
  );
}
