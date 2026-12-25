export type ShieldRule =
  | { id: string; type: "regex_replace"; pattern: string; flags?: string; replacement: string; description?: string }
  | { id: string; type: "phonetic_map"; map: Record<string, string>; description?: string }
  | { id: string; type: "verbalize_inr"; description?: string }
  | { id: string; type: "strip_stray_angles"; description?: string };

export interface ShieldRulesFile {
  version: number;
  rules: ShieldRule[];
}

export interface AppliedRule {
  ruleId: string;
  description: string;
  before: string;
  after: string;
}

export interface ShieldResult {
  original: string;
  text: string;
  chunks: string[];
  applied: AppliedRule[];
  elapsedMs: number;
}

export const EMOTION_TAGS = ["happy", "sad", "angry", "fear", "confused", "lust", "whisper", "shout"] as const;
const VALID_TAG_RE = /<\/?(?:happy|sad|angry|fear|confused|lust|whisper|shout)>/g;
const TAG_TOKEN_RE = /<(\/?)([a-z]+)>/g;

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return TENS[t] + (o ? ` ${ONES[o]}` : "");
}

/** Indian numbering: 1,50,000 -> "one lakh fifty thousand". */
export function indianNumberWords(value: number): string {
  if (!Number.isFinite(value) || value < 0) return String(value);
  let n = Math.floor(value);
  if (n === 0) return "zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const hundred = Math.floor(n / 100);
  n %= 100;
  if (crore) parts.push(`${indianNumberWords(crore)} crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} thousand`);
  if (hundred) parts.push(`${ONES[hundred]} hundred`);
  if (n) parts.push(twoDigits(n));
  return parts.join(" ");
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function verbalizeInr(text: string): string {
  return text.replace(/(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)(?:\/-)?/gi, (_m, raw: string) => {
    const cleaned = raw.replace(/,/g, "");
    const [whole, frac] = cleaned.split(".");
    const rupees = indianNumberWords(Number(whole));
    const paise = frac ? Number(frac.padEnd(2, "0")) : 0;
    return paise > 0 ? `${rupees} rupees and ${twoDigits(paise)} paise` : `${rupees} rupees`;
  });
}

function applyPhoneticMap(text: string, map: Record<string, string>): string {
  let out = text;
  for (const [from, to] of Object.entries(map)) {
    if (/^[A-Za-z][A-Za-z0-9 ]*$/.test(from)) {
      out = out.replace(new RegExp(`\\b${escapeRegex(from)}\\b`, "g"), to);
    } else {
      out = out.split(from).join(to);
    }
  }
  return out;
}

function stripStrayAngles(text: string): string {
  const protectedTags: string[] = [];
  let out = text.replace(VALID_TAG_RE, (m) => {
    protectedTags.push(m);
    return `\u0000${protectedTags.length - 1}\u0000`;
  });
  out = out.replace(/[<>]/g, " ");
  return out.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => protectedTags[Number(i)]);
}

const NESTED_QUANTIFIER = /\([^)]*(?:[+*]|\{[\d,]+\})[^)]*\)\s*(?:[+*{]|\{[\d,]+\})/;
const STACKED_QUANTIFIER = /(?:\+|\*|\{[\d,]+\})\s*(?:\+|\*|\{[\d,]+\})/;

/** Returns problems with a rule; empty means valid. */
export function validateRule(rule: unknown): string[] {
  const problems: string[] = [];
  const r = rule as Partial<ShieldRule> & { pattern?: string; flags?: string; replacement?: string; map?: Record<string, string> };
  if (!r || typeof r !== "object") return ["rule must be an object"];
  if (!r.id || typeof r.id !== "string") problems.push("id is required");
  if (r.type === "regex_replace") {
    if (typeof r.pattern !== "string" || r.pattern.length === 0) problems.push("pattern is required");
    else if (r.pattern.length > 300) problems.push("pattern is longer than 300 chars");
    else {
      if (NESTED_QUANTIFIER.test(r.pattern) || STACKED_QUANTIFIER.test(r.pattern)) {
        problems.push("pattern may backtrack catastrophically (nested or stacked quantifiers)");
      }
      try {
        new RegExp(r.pattern, r.flags ?? "g");
      } catch {
        problems.push("pattern does not compile");
      }
    }
    if (r.flags && !/^[gimsuy]*$/.test(r.flags)) problems.push("flags may only contain g i m s u y");
    if (typeof r.replacement !== "string") problems.push("replacement is required");
  } else if (r.type === "phonetic_map") {
    if (!r.map || typeof r.map !== "object" || Array.isArray(r.map) || Object.keys(r.map).length === 0) problems.push("map is required");
    else if (Object.values(r.map).some((v) => typeof v !== "string")) problems.push("map values must be strings");
  } else if (r.type === "verbalize_inr" || r.type === "strip_stray_angles") {
    // no extra fields
  } else {
    problems.push(`unknown rule type: ${String(r.type)}`);
  }
  return problems;
}

function applyRule(text: string, rule: ShieldRule): string {
  if (rule.type === "regex_replace") return text.replace(new RegExp(rule.pattern, rule.flags ?? "g"), rule.replacement);
  if (rule.type === "phonetic_map") return applyPhoneticMap(text, rule.map);
  if (rule.type === "verbalize_inr") return verbalizeInr(text);
  if (rule.type === "strip_stray_angles") return stripStrayAngles(text);
  return text;
}

function updateOpenTags(open: string[], piece: string): string[] {
  const next = [...open];
  for (const m of piece.matchAll(TAG_TOKEN_RE)) {
    const closing = m[1] === "/";
    const name = m[2];
    if (!(EMOTION_TAGS as readonly string[]).includes(name)) continue;
    if (closing) {
      const idx = next.lastIndexOf(name);
      if (idx >= 0) next.splice(idx, 1);
    } else {
      next.push(name);
    }
  }
  return next;
}

function closeSuffix(open: string[]): string {
  return [...open].reverse().map((t) => `</${t}>`).join("");
}

function openPrefix(open: string[]): string {
  return open.map((t) => `<${t}>`).join("");
}

function splitLongPiece(piece: string, budget: number): string[] {
  if (piece.length <= budget) return [piece];
  const parts: string[] = [];
  let rest = piece;
  while (rest.length > budget) {
    let cut = -1;
    for (let i = Math.min(budget, rest.length - 1); i > 0; i--) {
      if (/[,\s;:]/.test(rest[i])) {
        cut = i + 1;
        break;
      }
    }
    if (cut <= 0) cut = budget;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/**
 * Splits text into chunks of at most `max` characters at sentence boundaries.
 * If a split lands inside an open emotion tag, the tag is closed on chunk N and
 * reopened on chunk N+1 so no chunk contains a malformed or stray tag.
 */
export function splitForTts(text: string, max = 500): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= max) return [trimmed];

  const sentences = (trimmed.match(/[^.!?।\n]+[.!?।]*\s*|\n+/g) ?? [trimmed]).map((s) => s.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  let open: string[] = [];

  for (const sentence of sentences) {
    const prefixLen = openPrefix(open).length;
    const suffixLen = closeSuffix(open).length;
    const budget = Math.max(1, max - prefixLen - suffixLen);
    const pieces = sentence.length <= budget ? [sentence] : splitLongPiece(sentence, budget);

    for (const piece of pieces) {
      const after = updateOpenTags(open, piece);
      const closingLen = closeSuffix(after).length;
      const sep = current && !current.endsWith(" ") && !piece.startsWith(" ") ? " " : "";
      const candidate = current + sep + piece;

      if (current && candidate.length + closingLen > max) {
        chunks.push((current + closeSuffix(open)).trim());
        current = openPrefix(open) + piece;
      } else {
        current = candidate;
      }
      open = after;
    }
  }
  if (current) chunks.push((current + closeSuffix(open)).trim());
  return chunks.filter(Boolean);
}

/** Deterministic preflight: applies every rule in order, records changes, and chunks for the 500-char limit. */
export function shield(text: string, rules: ShieldRule[]): ShieldResult {
  const started = performance.now();
  let current = text;
  const applied: AppliedRule[] = [];
  for (const rule of rules) {
    const before = current;
    current = applyRule(current, rule);
    if (current !== before) {
      applied.push({ ruleId: rule.id, description: rule.description ?? rule.type, before, after: current });
    }
  }
  current = current.trim();
  const chunks = splitForTts(current, 500);
  const elapsedMs = performance.now() - started;
  return { original: text, text: current, chunks, applied, elapsedMs };
}

/** Ten clean sentences (two with valid tags) that no auto rule may change. */
export const GOLDEN_SET: string[] = [
  "The last train leaves the station at midnight.",
  "Please confirm your appointment for tomorrow morning.",
  "Aaj mausam bahut accha hai, chalo bahar chalte hain.",
  "Mera naam Gourav hai aur main ek developer hoon.",
  "The quick brown fox jumps over the lazy dog.",
  "Your order has been confirmed and will arrive on Friday.",
  "<happy>You came back! I knew you would.</happy>",
  "<fear>Who's there? <happy>Oh, it's you! Come in.",
  "Please listen carefully to the following instructions.",
  "The total is due at the end of the month.",
];

/** Rejects a candidate rule that changes any golden sentence or runs slowly (ReDoS guard). */
export function checkGoldenSet(
  candidate: ShieldRule,
  existing: ShieldRule[],
  golden: string[] = GOLDEN_SET,
): { ok: boolean; reason?: string } {
  const problems = validateRule(candidate);
  if (problems.length > 0) return { ok: false, reason: problems.join("; ") };
  const started = performance.now();
  for (const g of golden) {
    const before = shield(g, existing).text;
    const after = shield(g, [...existing, candidate]).text;
    if (before !== after) return { ok: false, reason: `rule changes a golden sentence: "${g.slice(0, 60)}"` };
  }
  const elapsed = performance.now() - started;
  if (elapsed >= 5) return { ok: false, reason: `golden-set check took ${elapsed.toFixed(1)}ms (>= 5ms)` };
  return { ok: true };
}

/** Multiset of valid tags (opening + closing forms) in a string. */
export function validTagCounts(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of text.matchAll(VALID_TAG_RE)) counts[m[0]] = (counts[m[0]] ?? 0) + 1;
  return counts;
}
