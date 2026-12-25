import type { AppliedRule, ShieldRule } from "./shield-core";
import { shield } from "./shield-core";
import type { DocAiBlock } from "./sarvam";

export interface PdfHazard {
  rule: string;
  label: string;
  count: number;
  examples: string[];
}

export interface PdfPreflightResult {
  pages: number;
  blocks: number;
  raw: string;
  shielded: string;
  chunks: string[];
  applied: AppliedRule[];
  hazards: PdfHazard[];
  stats: {
    rawChars: number;
    shieldedChars: number;
    chunks: number;
    htmlTags: number;
    inrAmounts: number;
    urls: number;
    emoji: number;
    tableBlocks: number;
  };
}

const VALID_TAG = /^<\/?(?:happy|sad|angry|fear|confused|lust|whisper|shout)>$/i;

function matches(text: string, re: RegExp): string[] {
  return [...text.matchAll(re)].map((m) => m[0]);
}

/**
 * Document AI preflight: take the parsed blocks, rebuild the text a naive pipeline
 * would send to TTS, find what would break it, and run the deterministic shield.
 */
export function preflightDocument(blocks: DocAiBlock[], rules: ShieldRule[], pages = 0): PdfPreflightResult {
  const raw = blocks
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join("\n\n");
  const sh = shield(raw, rules);

  const htmlTags = matches(raw, /<[a-zA-Z][^>]*>/g).filter((t) => !VALID_TAG.test(t));
  const inr = matches(raw, /₹\s?[\d,]+(?:\.\d+)?|Rs\.?\s?[\d,]+/g);
  const urls = matches(raw, /https?:\/\/\S+/g);
  const emoji = matches(raw, /\p{Extended_Pictographic}/gu);
  const ssml = matches(raw, /<break\b[^>]*?\/?>/gi);
  const markdown = matches(raw, /\*\*[^*]+\*\*|^#{1,6}\s.+$/gm);
  const tableBlocks = blocks.filter((b) => b.layoutTag === "table").length;

  const hazards: PdfHazard[] = [];
  if (htmlTags.length > 0) {
    hazards.push({
      rule: "strip-html",
      label: "HTML tags from parsed tables and headings",
      count: htmlTags.length,
      examples: [...new Set(htmlTags)].slice(0, 6),
    });
  }
  if (inr.length > 0) {
    hazards.push({
      rule: "inr-amounts",
      label: "Rupee amounts that need Indian numbering",
      count: inr.length,
      examples: [...new Set(inr)].slice(0, 6),
    });
  }
  if (urls.length > 0) {
    hazards.push({ rule: "strip-urls", label: "Raw URLs that get read aloud", count: urls.length, examples: urls.slice(0, 3) });
  }
  if (emoji.length > 0) {
    hazards.push({ rule: "strip-emoji", label: "Emoji that should not be spoken", count: emoji.length, examples: [...new Set(emoji)].slice(0, 6) });
  }
  if (ssml.length > 0) {
    hazards.push({ rule: "ssml-break", label: "SSML break tags", count: ssml.length, examples: ssml.slice(0, 3) });
  }
  if (markdown.length > 0) {
    hazards.push({ rule: "markdown", label: "Markdown markers", count: markdown.length, examples: markdown.slice(0, 3) });
  }
  if (raw.length > 500) {
    hazards.push({
      rule: "chunk",
      label: "Long text — needs tag-balanced chunks under 500 characters",
      count: sh.chunks.length,
      examples: [`${raw.length} chars → ${sh.chunks.length} chunks`],
    });
  }

  return {
    pages,
    blocks: blocks.length,
    raw,
    shielded: sh.text,
    chunks: sh.chunks,
    applied: sh.applied,
    hazards,
    stats: {
      rawChars: raw.length,
      shieldedChars: sh.text.length,
      chunks: sh.chunks.length,
      htmlTags: htmlTags.length,
      inrAmounts: inr.length,
      urls: urls.length,
      emoji: emoji.length,
      tableBlocks,
    },
  };
}
