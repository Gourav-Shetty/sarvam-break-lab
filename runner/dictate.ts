import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { SarvamClient } from "./sarvam";

export interface DictateCase {
  id: string;
  title: string;
  languageCode: string;
  mode?: "transcribe" | "codemix" | "translit" | "verbatim";
  note?: string;
}

export interface DictateDiffItem {
  id: string;
  title: string;
  language_code: string;
  mode?: string;
  audioFile: string;
  saaras: string;
  dictateTranscript: string;
  dictateText: string;
  corrections: { heard: string; wrote: string; source: string }[];
  degraded: string | null;
  changed: boolean;
  change?: string;
  note?: string;
  latencyMs: number;
  ok: boolean;
  error?: string;
}

export const DICTATE_CASES: DictateCase[] = [
  {
    id: "limits-currency",
    title: "Currency amount",
    languageCode: "en-IN",
    note: "Dictate writes Indian numbering — 100000 becomes 1 lakh.",
  },
  {
    id: "limits-repeat",
    title: "Repeated characters",
    languageCode: "en-IN",
    note: "Dictate drops the filler repeat; Saaras keeps every sound.",
  },
  {
    id: "lang-hinglish",
    title: "Hinglish code-mix",
    languageCode: "hi-IN",
    mode: "codemix",
    note: "Saaras writes loanwords in Devanagari; Dictate keeps English words in Latin script.",
  },
  {
    id: "tag-markdown",
    title: "Markdown markup",
    languageCode: "en-IN",
    note: "Saaras spells out “underscore”; Dictate restores the literal symbol — which is why the shield still strips it.",
  },
  {
    id: "tag-ssml",
    title: "SSML break tag",
    languageCode: "en-IN",
    note: "Both read the tag aloud — the break is real.",
  },
];

/** Short human label for what Dictate changed relative to the raw Saaras transcript. */
export function describeChange(saaras: string, dictateText: string): string | undefined {
  const a = saaras.trim();
  const b = dictateText.trim();
  if (!a || !b || a === b) return undefined;
  if (/\d{4,}/.test(a) && /\b(lakh|lakhs|crore|crores|thousand|hundred)\b/i.test(b)) return "Indian numbering";
  if (/\bunderscore\b/i.test(a) && b.includes("_")) return "literal symbols";
  if (!/[A-Za-z]/.test(a) && /[A-Za-z]/.test(b)) return "code-mixed script";
  if (b.length < a.length && /^(\S+)[,.]?\s+\1\b/i.test(a)) return "fillers removed";
  if (b.length < a.length) return "cleaned";
  return "reformatted";
}

/**
 * Saaras-vs-Dictate differential: the same clip through raw speech-to-text and
 * through Dictate's finished-text layer. Shows what each product is for.
 */
export async function runDictateDifferential(
  client: Pick<SarvamClient, "stt" | "dictate">,
  opts: { audioDir: string; outDir?: string; cases?: DictateCase[] },
): Promise<DictateDiffItem[]> {
  const outDir = opts.outDir ?? "out";
  const cases = opts.cases ?? DICTATE_CASES;
  const items: DictateDiffItem[] = [];
  for (const c of cases) {
    const file = join(opts.audioDir, `${c.id}.wav`);
    const base: DictateDiffItem = {
      id: c.id,
      title: c.title,
      language_code: c.languageCode,
      mode: c.mode,
      audioFile: "",
      saaras: "",
      dictateTranscript: "",
      dictateText: "",
      corrections: [],
      degraded: null,
      changed: false,
      note: c.note,
      latencyMs: 0,
      ok: false,
    };
    if (!existsSync(file)) {
      items.push({ ...base, error: `missing clip ${file}` });
      continue;
    }
    const audio = readFileSync(file);
    const stt = await client.stt(audio, `${c.id}.wav`);
    const started = Date.now();
    const dict = await client.dictate(audio, `${c.id}.wav`, { languageCode: c.languageCode, mode: c.mode });
    const latencyMs = Date.now() - started;
    const saaras = stt.transcript ?? "";
    const dictateText = dict.text ?? "";
    const changed = Boolean(saaras && dictateText && saaras.trim() !== dictateText.trim());
    items.push({
      ...base,
      audioFile: join(opts.audioDir, `${c.id}.wav`).replace(/\\/g, "/").replace(new RegExp(`^${outDir.replace(/\\/g, "/")}/`), ""),
      saaras,
      dictateTranscript: dict.transcript ?? "",
      dictateText,
      corrections: dict.corrections ?? [],
      degraded: dict.degraded ?? null,
      changed,
      change: changed ? describeChange(saaras, dictateText) : undefined,
      latencyMs,
      ok: stt.ok && dict.ok,
      error: stt.ok && dict.ok ? undefined : stt.error ?? dict.error ?? "dictate failed",
    });
  }
  return items;
}
