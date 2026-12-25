import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { validateRule, type ShieldRule, type ShieldRulesFile } from "./shield-core";

export * from "./shield-core";

export const BASELINE_RULES_PATH = "data/shield-rules.json";
export const AUTO_RULES_PATH = "data/shield-auto-rules.json";

export function loadRules(path = BASELINE_RULES_PATH): ShieldRulesFile {
  if (!existsSync(path)) return { version: 1, rules: [] };
  const parsed = JSON.parse(readFileSync(path, "utf8")) as ShieldRulesFile;
  const rules = Array.isArray(parsed.rules) ? parsed.rules : [];
  for (const rule of rules) {
    const problems = validateRule(rule);
    if (problems.length > 0) throw new Error(`invalid shield rule ${String((rule as { id?: string }).id)}: ${problems.join("; ")}`);
  }
  return { version: parsed.version ?? 1, rules };
}

export function saveRules(path: string, file: ShieldRulesFile): void {
  writeFileSync(path, JSON.stringify(file, null, 2));
}

/** Appends a rule (replacing an existing rule with the same id) after validating it. */
export function appendRule(path: string, rule: ShieldRule): ShieldRulesFile {
  const problems = validateRule(rule);
  if (problems.length > 0) throw new Error(`invalid shield rule: ${problems.join("; ")}`);
  const file = loadRules(path);
  const idx = file.rules.findIndex((r) => r.id === rule.id);
  if (idx >= 0) file.rules[idx] = rule;
  else file.rules.push(rule);
  saveRules(path, file);
  return file;
}

/** Production rule set: baseline rules followed by auto-compiled rules. */
export function loadAllRules(
  baselinePath = BASELINE_RULES_PATH,
  autoPath = AUTO_RULES_PATH,
): ShieldRule[] {
  return [...loadRules(baselinePath).rules, ...loadRules(autoPath).rules];
}
