export const TAGS = [
  "<happy>",
  "<sad>",
  "<angry>",
  "<fear>",
  "<confused>",
  "<lust>",
  "<whisper>",
  "<shout>",
  "[LAUGH]",
  "[CRY]",
  "[SIGH]",
  "[COUGH]",
] as const;

const TAG_ALIASES: Record<string, string[]> = {
  "<happy>": ["happy", "हैप्पी", "हैपी"],
  "<sad>": ["sad", "सैड"],
  "<angry>": ["angry", "एंग्री"],
  "<fear>": ["fear", "फियर"],
  "<confused>": ["confused", "कन्फ्यूज्ड"],
  "<lust>": ["lust", "लस्ट"],
  "<whisper>": ["whisper", "व्हिस्पर"],
  "<shout>": ["shout", "शाउट"],
  "[LAUGH]": ["laugh", "लाफ", "लॉफ"],
  "[CRY]": ["cry", "क्राई"],
  "[SIGH]": ["sigh", "साइ"],
  "[COUGH]": ["cough", "कफ", "कॉफ"],
};

/** Remove any <...> or [...] tag token and collapse whitespace. */
export function stripTags(text: string): string {
  return text
    .replace(/<[^>]*>|\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan't\b/gi, "cannot"],
  [/\bwon't\b/gi, "will not"],
  [/\bshan't\b/gi, "shall not"],
  [/\bdon't\b/gi, "do not"],
  [/\b(\w+)n't\b/gi, "$1 not"],
  [/\bI'm\b/gi, "I am"],
  [/\b(\w+)'re\b/gi, "$1 are"],
  [/\b(\w+)'ve\b/gi, "$1 have"],
  [/\b(\w+)'ll\b/gi, "$1 will"],
  [/\b(\w+)'d\b/gi, "$1 would"],
  [/\b(it|that|there|what|who|he|she|here|where)'s\b/gi, "$1 is"],
  [/\blet's\b/gi, "let us"],
];

const NUMBER_WORDS: Record<string, string> = {
  "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven",
  "8": "eight", "9": "nine", "10": "ten", "11": "eleven", "12": "twelve", "13": "thirteen", "14": "fourteen",
  "15": "fifteen", "16": "sixteen", "17": "seventeen", "18": "eighteen", "19": "nineteen", "20": "twenty",
  "30": "thirty", "40": "forty", "50": "fifty", "60": "sixty", "70": "seventy", "80": "eighty", "90": "ninety",
};

/** Lowercase, expand contractions, map digits to words, strip punctuation/symbols, split on whitespace. */
export function normalizeWords(text: string): string[] {
  let s = text.toLowerCase().replace(/[’‘]/g, "'");
  for (const [pattern, replacement] of CONTRACTIONS) s = s.replace(pattern, replacement);
  return s
    .replace(/[\p{P}\p{S}]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => NUMBER_WORDS[w] ?? w);
}

function levenshtein(a: string[], b: string[]): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i++) dp[i][0] = i;
  for (let j = 0; j < cols; j++) dp[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

/** Word error rate: Levenshtein over word arrays divided by reference length. */
export function wordErrorRate(ref: string, hyp: string): number {
  const a = normalizeWords(ref);
  const b = normalizeWords(hyp);
  if (a.length === 0) return b.length === 0 ? 0 : 1;
  return levenshtein(a, b) / a.length;
}

/**
 * Returns the canonical spoken words of any tags that leaked into the transcript.
 * English aliases match as substrings of a token (laugh -> laughing); Devanagari
 * aliases match whole tokens.
 */
export function detectTagLeak(transcript: string, tags: string[]): string[] {
  const tokens = normalizeWords(transcript);
  const leaked: string[] = [];
  for (const tag of tags) {
    const aliases = TAG_ALIASES[tag];
    if (!aliases) continue;
    const hit = aliases.find((alias) =>
      /^[a-z]+$/.test(alias)
        ? tokens.some((t) => t.includes(alias))
        : tokens.includes(alias),
    );
    if (hit && !leaked.includes(hit)) leaked.push(hit);
  }
  return leaked;
}
