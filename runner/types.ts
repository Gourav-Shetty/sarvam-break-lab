import type { SarvamAIClient } from "sarvamai";

export type TtsRequest = Parameters<SarvamAIClient["textToSpeech"]["convert"]>[0];

export type Dimension =
  | "tag-adherence"
  | "tag-mechanics"
  | "languages"
  | "limits"
  | "voices"
  | "settings"
  | "mutations";

export type Verdict = "PASS" | "WARN" | "FAIL";
export type HumanVerdict = "confirmed" | "rejected" | null;

export interface TtsSettings {
  pace?: number;
  pitch?: number;
  loudness?: number;
  speech_sample_rate?: number;
  output_audio_codec?: string;
}

export interface Case {
  id: string;
  dimension: Dimension;
  title: string;
  text: string;
  language_code: string;
  speaker?: string;
  settings?: TtsSettings;
  expect?: { status?: number; tagLeak?: boolean; maxWer?: number };
  skipWer?: boolean;
  tags?: string[];
  notes?: string;
}

export interface TtsOutcome {
  ok: boolean;
  status: number;
  requestId?: string;
  warnings: string[];
  audio?: Buffer;
  codec?: string;
  latencyMs: number;
  error?: string;
}

export interface SttOutcome {
  ok: boolean;
  transcript?: string;
  languageCode?: string | null;
  error?: string;
}

export interface AudioMetrics {
  durationSec: number;
  rms: number;
  peak: number;
  clippingRatio: number;
  silenceRatio: number;
  leadingSilenceSec: number;
  maxStallSec: number;
  stallCount: number;
}

export interface Finding {
  rule: string;
  severity: "FAIL" | "WARN";
  message: string;
}

export interface CaseResult {
  caseId: string;
  title: string;
  dimension: Dimension;
  verdict: Verdict;
  findings: Finding[];
  status: number;
  latencyMs: number;
  warnings: string[];
  requestId?: string;
  transcript?: string;
  detectedLanguage?: string | null;
  metrics?: AudioMetrics;
  wer?: number;
  tagLeak?: boolean;
  audioFile?: string;
  chars?: number;
  humanVerdict?: HumanVerdict;
  reviewedAt?: string;
}

export interface RunSummary {
  total: number;
  pass: number;
  warn: number;
  fail: number;
  byDimension: Record<Dimension, { total: number; pass: number; warn: number; fail: number }>;
  latency: { p50: number; p95: number; max: number };
  worstOffenders: string[];
}

export interface RunResult {
  runId: string;
  startedAt: string;
  finishedAt: string;
  suiteVersion: string;
  cases: CaseResult[];
  summary: RunSummary;
}
