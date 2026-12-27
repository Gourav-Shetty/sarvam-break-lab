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

const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

function toAsciiDigits(raw: string): string {
  return raw.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
}

function formatInrMatch(raw: string): string {
  const cleaned = toAsciiDigits(raw).replace(/,/g, "");
  const [whole, frac] = cleaned.split(".");
  const rupees = indianNumberWords(Number(whole));
  const paise = frac ? Number(frac.padEnd(2, "0")) : 0;
  return paise > 0 ? `${rupees} rupees and ${twoDigits(paise)} paise` : `${rupees} rupees`;
}

function verbalizeInr(text: string): string {
  const numGroup = "([0-9०-९][0-9०-९,]*(?:\\.[0-9०-९]{1,2})?)";
  const prefixRe = new RegExp(`(?<![A-Za-z])(?:₹|Rs\\.?|INR)\\s*${numGroup}(?:\\/-)?`, "gi");
  const suffixRe = new RegExp(`${numGroup}\\s*₹(?:\\/-)?`, "g");
  return text
    .replace(prefixRe, (_m, raw: string) => formatInrMatch(raw))
    .replace(suffixRe, (_m, raw: string) => formatInrMatch(raw));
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

const STACKED_QUANTIFIER = /(?:\+|\*|\{[\d,]+\})\s*(?:\+|\*|\{[\d,]+\})/;
const QUANTIFIER = /(?:\+|\*|\{[\d,]+\})/;
const Q_MARK = "\u0001";
const A_MARK = "\u0002";

/**
 * Conservative ReDoS guard: rejects any group that is quantified while containing
 * a quantifier (through any depth of nesting) or an alternation (overlapping branches).
 */
function hasNestedQuantifier(pattern: string): boolean {
  let s = pattern.replace(/\\./g, "x").replace(/\[[^\]]*\]/g, "x");
  let flagged = false;
  const groupRe = /\(([^()]*)\)(\s*(?:\+|\*|\{[\d,]+\}))?/g;
  for (let pass = 0; pass < 25; pass++) {
    let changed = false;
    s = s.replace(groupRe, (_m, inner: string, quant: string | undefined) => {
      changed = true;
      const innerHasQuant = QUANTIFIER.test(inner) || inner.includes(Q_MARK);
      const innerHasAlt = inner.includes("|") || inner.includes(A_MARK);
      if (quant && (innerHasQuant || innerHasAlt)) flagged = true;
      return quant || innerHasQuant ? Q_MARK : innerHasAlt ? A_MARK : "x";
    });
    if (!changed) break;
  }
  return flagged;
}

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
      if (hasNestedQuantifier(r.pattern) || STACKED_QUANTIFIER.test(r.pattern)) {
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

const TOKEN_RE = /<[^>]*>|\[[^\]]*\]/g;

/** Finds a cut index in 1..available, preferring whitespace / sentence ends, then commas, then a hard cut. */
function splitTextAt(text: string, available: number): number {
  const limit = Math.min(available - 1, text.length - 1);
  for (let i = limit; i > 0; i--) {
    const ch = text[i];
    if (/\s/.test(ch)) return i + 1;
    if (/[.!?।]/.test(ch) && (i + 1 >= text.length || /\s/.test(text[i + 1]))) return i + 1;
  }
  for (let i = limit; i > 0; i--) {
    if (/[,;:]/.test(text[i])) return i + 1;
  }
  return Math.max(1, available);
}

/**
 * Splits text into chunks of at most `max` characters. Tags are atomic tokens, so a
 * cut never lands inside a tag. If a split happens while an emotion tag is open, the
 * tag is closed on chunk N and reopened on chunk N+1. Text characters are preserved.
 */
export function splitForTts(text: string, max = 500): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= max) return [trimmed];

  const tokens: { tag: boolean; value: string }[] = [];
  let last = 0;
  for (const m of trimmed.matchAll(TOKEN_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) tokens.push({ tag: false, value: trimmed.slice(last, idx) });
    tokens.push({ tag: true, value: m[0] });
    last = idx + m[0].length;
  }
  if (last < trimmed.length) tokens.push({ tag: false, value: trimmed.slice(last) });

  const chunks: string[] = [];
  let current = "";
  let open: string[] = [];

  const flush = () => {
    if (current.length > openPrefix(open).length) chunks.push(current + closeSuffix(open));
    current = openPrefix(open);
  };

  for (const token of tokens) {
    if (token.tag) {
      const after = updateOpenTags(open, token.value);
      if (current.length + token.value.length + closeSuffix(after).length > max && current.length > openPrefix(open).length) {
        flush();
      }
      current += token.value;
      open = after;
      continue;
    }
    let rest = token.value;
    while (rest.length > 0) {
      let available = max - current.length - closeSuffix(open).length;
      if (available <= 0) {
        flush();
        available = max - current.length - closeSuffix(open).length;
      }
      if (rest.length <= available) {
        current += rest;
        rest = "";
      } else {
        const cut = splitTextAt(rest, Math.max(1, available));
        current += rest.slice(0, cut);
        rest = rest.slice(cut);
        flush();
      }
    }
  }
  if (current.length > openPrefix(open).length) chunks.push(current + closeSuffix(open));
  return chunks;
}

const NAMED_ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/** Decodes HTML entities so markup hidden as `&lt;break/&gt;` reaches the tag rules. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
      try {
        return String.fromCodePoint(code);
      } catch {
        return m;
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? m;
  });
}

/** Removes zero-width, bidi-control and C0/C1 control characters that TTS engines may read or choke on. */
function stripInvisible(text: string): string {
  return text.replace(INVISIBLE_RE, "").replace(CONTROL_RE, "");
}

/** Removes Markdown code fences and inline backticks while keeping the code text. */
function stripCodeFences(text: string): string {
  return text.replace(/```[A-Za-z0-9_+-]*[ \t]*\r?\n?/g, "").replace(/`([^`\n]+)`/g, "$1");
}

/** Keeps the visible text of Markdown links/images and drops the URL. */
function stripMarkdownLinks(text: string): string {
  return text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1");
}

const BUILTIN_STEPS: { id: string; description: string; fn: (text: string) => string }[] = [
  { id: "decode-html-entities", description: "Decode HTML entities so hidden markup reaches the tag rules", fn: decodeEntities },
  { id: "strip-invisible", description: "Remove zero-width, bidi-control and control characters", fn: stripInvisible },
  { id: "strip-code-fences", description: "Remove Markdown code fences and inline backticks", fn: stripCodeFences },
  { id: "strip-markdown-links", description: "Keep Markdown link text and drop the URL", fn: stripMarkdownLinks },
];

/** Deterministic preflight: built-in normalization, then every rule in order, recorded and chunked for the 500-char limit. */
export function shield(text: string, rules: ShieldRule[]): ShieldResult {
  const started = performance.now();
  let current = text;
  const applied: AppliedRule[] = [];
  for (const step of BUILTIN_STEPS) {
    const before = current;
    current = step.fn(current);
    if (current !== before) {
      applied.push({ ruleId: step.id, description: step.description, before, after: current });
    }
  }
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

/** Clean sentences (including all 12 valid tags) that no auto rule may change. */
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
  "<sad>Goodbye.</sad> <angry>No!</angry> <confused>Wait?</confused> <lust>Stay.</lust> <whisper>Shh.</whisper> <shout>Run!</shout>",
  "[LAUGH] [CRY] [SIGH] [COUGH]",
];

/** Rejects a candidate rule that changes any golden sentence or runs slowly (ReDoS guard). */
export function checkGoldenSet(
  candidate: ShieldRule,
  existing: ShieldRule[],
  golden: string[] = GOLDEN_SET,
): { ok: boolean; reason?: string } {
  const problems = validateRule(candidate);
  if (problems.length > 0) return { ok: false, reason: problems.join("; ") };
  const withCandidate = [...existing, candidate];
  // Warm up the regex JIT so the timing check measures the rule, not cold-start noise.
  shield("warmup sentence", withCandidate);
  // Worst-case probe: a long run of one character followed by a non-match.
  const probe = "a".repeat(24) + "!";
  let elapsed = Infinity;
  for (let pass = 0; pass < 2; pass++) {
    const started = performance.now();
    for (const g of golden) {
      const before = shield(g, existing).text;
      const after = shield(g, withCandidate).text;
      if (before !== after) return { ok: false, reason: `rule changes a golden sentence: "${g.slice(0, 60)}"` };
    }
    shield(probe, withCandidate);
    elapsed = Math.min(elapsed, performance.now() - started);
  }
  if (elapsed >= 25) return { ok: false, reason: `golden-set check took ${elapsed.toFixed(1)}ms (>= 25ms)` };
  return { ok: true };
}

/** Multiset of valid tags (opening + closing forms) in a string. */
export function validTagCounts(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of text.matchAll(VALID_TAG_RE)) counts[m[0]] = (counts[m[0]] ?? 0) + 1;
  return counts;
}

/** Order-independent signature of the valid-tag multiset. */
export function validTagSignature(text: string): string {
  const counts = validTagCounts(text);
  return Object.keys(counts)
    .sort()
    .map((k) => `${k}:${counts[k]}`)
    .join("|");
}
