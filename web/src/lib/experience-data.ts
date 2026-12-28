import type { ChaosPublic } from "./data";

/** Real assets shipped under web/public/experience/film/. */
export const EXPERIENCE_FILM = "experience/film/chaosvoice-film-720p.mp4";
export const EXPERIENCE_FILM_POSTER = "experience/film/01-brand.webp";

/** Resolves a public asset path against the Vite base URL (works on Railway and the Pages mirror). */
export function experienceAsset(rel: string): string {
  return `${import.meta.env.BASE_URL}${rel}`;
}

/** Seven real trap clips that drive the audio-reactive hero pills. */
export interface ExperiencePill {
  id: string;
  label: string;
  clip: string;
  trap: string;
}

export const EXPERIENCE_PILLS: ExperiencePill[] = [
  { id: "ssml", label: "SSML", clip: "audio/chaos/tag-ssml.mp3", trap: "SSML break tag" },
  { id: "hinglish", label: "HINGLISH", clip: "audio/chaos/lang-hinglish.mp3", trap: "Hinglish code-switch" },
  { id: "markdown", label: "MARKDOWN", clip: "audio/chaos/tag-markdown.mp3", trap: "Markdown markup" },
  { id: "closed", label: "CLOSED TAG", clip: "audio/chaos/tag-closed-sound.mp3", trap: "Closed sound tag" },
  { id: "devanagari", label: "DEVANAGARI", clip: "audio/chaos/tag-devanagari-tag.mp3", trap: "Devanagari tag" },
  { id: "rupee", label: "RUPEE", clip: "audio/chaos/limits-currency.mp3", trap: "Indian currency" },
  { id: "emoji", label: "EMOJI", clip: "audio/limits-emoji.mp3", trap: "Emoji in text" },
];

/** Three moves, one loop: preflight, red-team, prove. Each row plays a real clip on hover/focus. */
export interface ExperienceService {
  id: string;
  index: string;
  title: string;
  copy: string;
  clip: string;
  marquee: string;
}

export const EXPERIENCE_SERVICES: ExperienceService[] = [
  {
    id: "preflight",
    index: "01",
    title: "PREFLIGHT",
    copy: "Deterministic rules clean the text before it reaches the voice. No LLM, no network, under a millisecond.",
    clip: "audio/chaos/immunized-mut-g1-0-after.mp3",
    marquee: "SSML · MARKDOWN · INR · EMOJI · URLS · TAGS · WHITESPACE · ",
  },
  {
    id: "red-team",
    index: "02",
    title: "RED-TEAM",
    copy: "An evolutionary fuzzer mutates one trap into harder children and scores every clip with Saaras.",
    clip: "audio/chaos/mut-g1-0.mp3",
    marquee: "54 NODES · 25 BREAKS · 3 GENERATIONS · MAX SCORE 70 · ",
  },
  {
    id: "prove",
    index: "03",
    title: "PROVE",
    copy: "Every fix is re-spoken and re-transcribed. The before and after clips are the evidence.",
    clip: "audio/chaos/immunized-mut-g2-28-before.mp3",
    marquee: "BEFORE → AFTER · WER 4.00 → 0.00 · 10.24S → 2.48S · ",
  },
];

/** Honest display labels for 13 real breaks from chaos.json (all have a real raw clip in web/public/audio/chaos/). */
export interface ExperienceBreakMeta {
  nodeId: string;
  title: string;
  tags: string[];
}

export const EXPERIENCE_BREAK_META: ExperienceBreakMeta[] = [
  { nodeId: "mut-g1-0", title: "SSML + TAGS", tags: ["SSML", "TAGS", "HEALED"] },
  { nodeId: "mut-g2-28", title: "HINGLISH + RUPEE", tags: ["HINGLISH", "RUPEE", "HEALED"] },
  { nodeId: "mut-g2-33", title: "MARKDOWN + HTML", tags: ["MARKDOWN", "HTML", "HEALED"] },
  { nodeId: "mut-g1-21", title: "TAG OVERCROWD", tags: ["TAGS", "HEALED"] },
  { nodeId: "mut-g2-27", title: "SSML + RUPEE", tags: ["SSML", "RUPEE", "HEALED"] },
  { nodeId: "mut-g3-37", title: "HOMOGRAPH TRAP", tags: ["SSML", "HOMOGRAPH"] },
  { nodeId: "mut-g3-42", title: "RUPEE + MARKDOWN", tags: ["RUPEE", "MARKDOWN"] },
  { nodeId: "mut-g1-4", title: "MARKDOWN NEST", tags: ["MARKDOWN", "TAGS"] },
  { nodeId: "tag-ssml", title: "SSML BREAK", tags: ["SSML"] },
  { nodeId: "tag-devanagari-tag", title: "DEVANAGARI TAG", tags: ["DEVANAGARI"] },
  { nodeId: "mut-g1-7", title: "CLOSED SOUND TAG", tags: ["CLOSED TAG", "MARKDOWN"] },
  { nodeId: "mut-g1-13", title: "RUPEE + MARKUP", tags: ["RUPEE", "MARKUP"] },
  { nodeId: "mut-g1-25", title: "SOUND-ALIKE", tags: ["SOUND-ALIKE", "SSML"] },
];

export interface ExperienceBreak {
  nodeId: string;
  title: string;
  tags: string[];
  score: number;
  generation: number;
  trap: string;
  text: string;
  transcript: string;
  wer: number | null;
  durationSec: number;
  audioFile: string;
  peaks: number[];
  healed: boolean;
  beforeAudioFile: string | null;
  afterAudioFile: string | null;
  beforeWer: number | null;
  afterWer: number | null;
  beforeDurationSec: number | null;
  afterDurationSec: number | null;
  beforePeaks: number[];
  afterPeaks: number[];
  elapsedMs: number | null;
  ruleIds: string[];
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function peaksOf(v: unknown): number[] {
  return Array.isArray(v) ? v.filter((n): n is number => typeof n === "number" && Number.isFinite(n)) : [];
}

/** Joins the 13 display labels with the real chaos run. Missing nodes are skipped, never faked. */
export function selectExperienceBreaks(
  chaos: ChaosPublic | null | undefined,
  meta: ExperienceBreakMeta[] = EXPERIENCE_BREAK_META,
): ExperienceBreak[] {
  if (!chaos || !Array.isArray(chaos.nodes)) return [];
  const out: ExperienceBreak[] = [];
  for (const m of meta) {
    const node = chaos.nodes.find((n) => n.id === m.nodeId);
    if (!node) continue;
    const im = (chaos.immunized ?? []).find((i) => i.nodeId === m.nodeId);
    const before = im?.before;
    const after = im?.after;
    out.push({
      nodeId: m.nodeId,
      title: m.title,
      tags: m.tags,
      score: num(node.score) ?? 0,
      generation: num(node.generation) ?? 0,
      trap: node.trap ?? "",
      text: node.text ?? "",
      transcript: node.result?.transcript ?? "",
      wer: num(node.result?.wer),
      durationSec: num(node.result?.metrics?.durationSec) ?? 0,
      audioFile: `audio/chaos/${node.id}.mp3`,
      peaks: peaksOf(node.peaks),
      healed: Boolean(im),
      beforeAudioFile: before?.result?.audioFile ?? null,
      afterAudioFile: after?.result?.audioFile ?? null,
      beforeWer: num(before?.result?.wer),
      afterWer: num(after?.result?.wer),
      beforeDurationSec: num(before?.result?.metrics?.durationSec),
      afterDurationSec: num(after?.result?.metrics?.durationSec),
      beforePeaks: peaksOf(before?.peaks),
      afterPeaks: peaksOf(after?.peaks),
      elapsedMs: num(im?.elapsedMs),
      ruleIds: im ? (im.coveredBy && im.coveredBy.length > 0 ? im.coveredBy : (im.applied ?? []).map((a) => a.ruleId)) : [],
    });
  }
  return out;
}

/** Seven real trap channels for the SHIELD section: 5 healed pairs (raw + shielded audio) and 2 seeds (raw audio only). */
export interface ExperienceChannelMeta {
  id: string;
  label: string;
  nodeId: string;
  still: string;
}

export const EXPERIENCE_CHANNEL_META: ExperienceChannelMeta[] = [
  { id: "ssml", label: "SSML + TAGS", nodeId: "mut-g1-0", still: "02-one-sentence.webp" },
  { id: "hinglish", label: "HINGLISH + RUPEE", nodeId: "mut-g2-28", still: "03-attack-tree.webp" },
  { id: "markdown", label: "MARKDOWN + HTML", nodeId: "mut-g2-33", still: "04-prism.webp" },
  { id: "overcrowd", label: "TAG OVERCROWD", nodeId: "mut-g1-21", still: "05-heal-70-30.webp" },
  { id: "ssml-rupee", label: "SSML + RUPEE", nodeId: "mut-g2-27", still: "06-five-fixes.webp" },
  { id: "closed", label: "CLOSED TAG", nodeId: "tag-closed-sound", still: "07-shield.webp" },
  { id: "devanagari", label: "DEVANAGARI TAG", nodeId: "tag-devanagari-tag", still: "08-ten-languages.webp" },
];

export interface ExperienceChannel {
  id: string;
  label: string;
  nodeId: string;
  trap: string;
  raw: string;
  clip: string;
  afterClip: string | null;
  still: string;
  healed: boolean;
}

/** Joins the 7 channel labels with the real chaos run. Missing nodes are skipped, never faked. */
export function selectExperienceChannels(
  chaos: ChaosPublic | null | undefined,
  meta: ExperienceChannelMeta[] = EXPERIENCE_CHANNEL_META,
): ExperienceChannel[] {
  if (!chaos || !Array.isArray(chaos.nodes)) return [];
  const out: ExperienceChannel[] = [];
  for (const m of meta) {
    const node = chaos.nodes.find((n) => n.id === m.nodeId);
    if (!node) continue;
    const im = (chaos.immunized ?? []).find((i) => i.nodeId === m.nodeId);
    out.push({
      id: m.id,
      label: m.label,
      nodeId: m.nodeId,
      trap: node.trap ?? "",
      raw: node.text ?? "",
      clip: im?.before?.result?.audioFile ?? `audio/chaos/${node.id}.mp3`,
      afterClip: im?.after?.result?.audioFile ?? null,
      still: `experience/film/${m.still}`,
      healed: Boolean(im),
    });
  }
  return out;
}

export interface ExperienceStats {
  nodes: number | null;
  breaks: number | null;
  maxScore: number | null;
  healed: number | null;
  languages: number;
  maxShieldMs: number | null;
  shieldLabel: string;
}

/** Run-level numbers for the experience, read straight from chaos.json. */
export function experienceStats(chaos: ChaosPublic | null | undefined, languageCount: number): ExperienceStats {
  const languages = Number.isFinite(languageCount) ? languageCount : 0;
  if (!chaos) {
    return { nodes: null, breaks: null, maxScore: null, healed: null, languages, maxShieldMs: null, shieldLabel: "..." };
  }
  const times = (chaos.immunized ?? [])
    .map((i) => i.elapsedMs)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const maxShieldMs = times.length > 0 ? Math.max(...times) : null;
  const shieldLabel = maxShieldMs == null ? "..." : maxShieldMs < 1 ? "<1MS" : `${maxShieldMs.toFixed(2)}MS`;
  return {
    nodes: num(chaos.summary?.total),
    breaks: num(chaos.summary?.breaks),
    maxScore: num(chaos.summary?.maxScore),
    healed: Array.isArray(chaos.immunized) ? chaos.immunized.length : null,
    languages,
    maxShieldMs,
    shieldLabel,
  };
}

export interface ExperienceFaqItem {
  id: string;
  q: string;
  a: string;
}

export function experienceFaq(stats: ExperienceStats): ExperienceFaqItem[] {
  const nodes = stats.nodes ?? 54;
  const breaks = stats.breaks ?? 25;
  const healed = stats.healed ?? 5;
  const slowest = stats.maxShieldMs != null ? stats.maxShieldMs.toFixed(2) : "0.86";
  return [
    {
      id: "what",
      q: "What does ChaosVoice actually do?",
      a: "It red-teams the text input of Sarvam's latest TTS model, then runs a deterministic preflight shield before synthesis. Paste a bill, a WhatsApp forward or LLM markdown and it repairs the traps before the voice reads them.",
    },
    {
      id: "llm",
      q: "Does it call an LLM in the hot path?",
      a: "No. The shield is plain TypeScript rules plus four built-in normalization steps. No model, no network, no API key. The fuzzer uses Sarvam 105B offline to find new traps; the shield itself runs in under a millisecond.",
    },
    {
      id: "languages",
      q: "Which languages does it cover?",
      a: `${stats.languages} languages: English plus Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia. Ten of ten Indian languages passed the end-to-end Mayura, shield, TTS and Saaras loop.`,
    },
    {
      id: "speed",
      q: "Is it really under a millisecond?",
      a: `Yes. The slowest recorded shield pass across the ${healed} immunized specimens is ${slowest} ms, and the hero console times the real shield in your browser. The ${nodes}-node attack tree, ${breaks} breaks and 67-case break board are all from real runs.`,
    },
  ];
}

export interface ExperienceFrame {
  file: string;
  caption: string;
}

export const EXPERIENCE_FRAMES: ExperienceFrame[] = [
  { file: "experience/film/01-brand.webp", caption: "01 / BRAND" },
  { file: "experience/film/02-one-sentence.webp", caption: "02 / ONE SENTENCE" },
  { file: "experience/film/03-attack-tree.webp", caption: "03 / ATTACK TREE" },
  { file: "experience/film/05-heal-70-30.webp", caption: "05 / HEAL 70 → 30" },
  { file: "experience/film/07-shield.webp", caption: "07 / SHIELD" },
  { file: "experience/film/08-ten-languages.webp", caption: "08 / TEN LANGUAGES" },
  { file: "experience/film/11-ecosystem.webp", caption: "11 / ECOSYSTEM" },
  { file: "experience/film/13-break-it-yourself.webp", caption: "13 / BREAK IT YOURSELF" },
];
