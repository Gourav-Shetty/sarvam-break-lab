/** Plain-language descriptions of shield fixes, for the consumer app (never show rule IDs there). */
export const PLAIN_FIXES: Record<string, string> = {
  "ssml-break": "Turned a pause tag into a natural pause",
  "strip-html": "Removed formatting that would be read aloud",
  "strip-unknown-bracket-tags": "Removed brackets that would be read aloud",
  "closed-sound-tag": "Removed a sound tag that would be read aloud",
  "markdown-bold": "Removed **bold** marks",
  "markdown-italic-star": "Removed *italic* marks",
  "markdown-italic-underscore": "Removed _italic_ marks",
  "inr-amounts": "Read rupee amounts in Indian words",
  "devanagari-tags": "Turned a Hindi emotion tag into a real emotion",
  "phonetic-map": "Fixed a word that's often mispronounced",
  "strip-urls": "Removed a link",
  "strip-emoji": "Removed emoji",
  "strip-stray-angles": "Removed stray < > marks",
  "collapse-spaces": "Tidied extra spaces",
  "strip-escaped-quotes": "Removed backslashes before quotes",
  "decode-html-entities": "Decoded hidden HTML characters",
  "strip-invisible": "Removed invisible characters",
  "strip-code-fences": "Removed code marks",
  "strip-markdown-links": "Kept the link text, dropped the URL",
};

/** One plain-language line for a rule id; unknown ids fall back to a safe generic line. */
export function plainFix(ruleId: string): string {
  return PLAIN_FIXES[ruleId] ?? "Cleaned the text";
}

/** Plain-language fixes for the applied rules, de-duplicated in order. */
export function plainFixes(applied: { ruleId: string }[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const a of applied) {
    const line = plainFix(a.ruleId);
    if (!seen.has(line)) {
      seen.add(line);
      out.push(line);
    }
  }
  return out;
}
