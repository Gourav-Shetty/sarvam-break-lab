import { shield, type ShieldResult, type ShieldRule } from "../../../runner/shield-core";

/** Runs the deterministic shield in the browser (no backend needed). */
export function runShield(text: string, rules: ShieldRule[]): ShieldResult {
  return shield(text, rules);
}
