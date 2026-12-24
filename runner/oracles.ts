import type { AudioMetrics, Case, CaseResult, Finding, SttOutcome, TtsOutcome, Verdict } from "./types";
import { detectTagLeak, stripTags, wordErrorRate } from "./text";

export interface OracleResult {
  verdict: Verdict;
  findings: Finding[];
  wer?: number;
  tagLeak?: boolean;
}

const PURE_LANGUAGE_EXCEPTIONS = new Set(["lang-hinglish", "lang-hi-romanised", "lang-en-place"]);

function worst(findings: Finding[], fallback: Verdict): Verdict {
  if (findings.some((f) => f.severity === "FAIL")) return "FAIL";
  if (findings.some((f) => f.severity === "WARN")) return "WARN";
  return fallback;
}

export function evaluateCase(
  c: Case,
  tts: TtsOutcome,
  stt: SttOutcome | null,
  metrics: AudioMetrics | null,
): OracleResult {
  const findings: Finding[] = [];
  const expectedStatus = c.expect?.status ?? 200;

  // Expected-error cases are transport-only checks.
  if (expectedStatus !== 200) {
    if (tts.status === expectedStatus) return { verdict: "PASS", findings };
    findings.push({
      rule: "transport",
      severity: "FAIL",
      message: `expected HTTP ${expectedStatus}, got ${tts.status}${tts.error ? ` (${tts.error})` : ""}`,
    });
    return { verdict: "FAIL", findings };
  }

  if (!tts.ok || tts.status !== 200) {
    findings.push({
      rule: "transport",
      severity: "FAIL",
      message: `expected HTTP 200, got ${tts.status}${tts.error ? ` (${tts.error})` : ""}`,
    });
    return { verdict: "FAIL", findings };
  }

  if (!tts.audio || tts.audio.length === 0) {
    findings.push({ rule: "empty-audio", severity: "FAIL", message: "HTTP 200 but no audio was returned" });
    return { verdict: "FAIL", findings };
  }

  if (tts.warnings.length > 0) {
    findings.push({ rule: "warnings", severity: "WARN", message: `warnings: ${tts.warnings.join("; ")}` });
  }

  if (tts.latencyMs > 30000) {
    findings.push({ rule: "latency", severity: "FAIL", message: `latency ${(tts.latencyMs / 1000).toFixed(1)}s > 30s` });
  } else if (tts.latencyMs > 10000) {
    findings.push({ rule: "latency", severity: "WARN", message: `latency ${(tts.latencyMs / 1000).toFixed(1)}s > 10s` });
  }

  if (metrics) {
    if (metrics.durationSec < 0.3) {
      findings.push({ rule: "duration", severity: "FAIL", message: `audio is ${metrics.durationSec.toFixed(2)}s (< 0.3s)` });
    }
    if (metrics.clippingRatio > 0.001) {
      findings.push({ rule: "clipping", severity: "FAIL", message: `clipping ratio ${(metrics.clippingRatio * 100).toFixed(2)}% > 0.1%` });
    }
    if (metrics.silenceRatio > 0.6) {
      findings.push({ rule: "silence", severity: "WARN", message: `silence ratio ${(metrics.silenceRatio * 100).toFixed(0)}% > 60%` });
    }
  }

  let wer: number | undefined;
  let tagLeak: boolean | undefined;

  if (!stt) {
    findings.push({ rule: "stt-unavailable", severity: "WARN", message: "STT was not run for this clip" });
  } else if (!stt.ok) {
    findings.push({ rule: "stt-unavailable", severity: "WARN", message: `STT failed: ${stt.error ?? "unknown error"}` });
  } else {
    const transcript = stt.transcript ?? "";
    if (c.tags && c.tags.length > 0) {
      const leaked = detectTagLeak(transcript, c.tags);
      tagLeak = leaked.length > 0;
      if (tagLeak) {
        findings.push({ rule: "tag-leak", severity: "FAIL", message: `spoken tag words: ${leaked.join(", ")}` });
      }
    }
    if (!c.skipWer) {
      wer = wordErrorRate(stripTags(c.text), transcript);
      const maxWer = c.expect?.maxWer ?? 0.25;
      if (wer > maxWer) {
        findings.push({ rule: "word-drop", severity: "FAIL", message: `WER ${wer.toFixed(2)} > ${maxWer}` });
      } else if (wer > 0.1) {
        findings.push({ rule: "word-drop", severity: "WARN", message: `WER ${wer.toFixed(2)} > 0.10` });
      }
    }
    if (c.dimension === "languages" && !PURE_LANGUAGE_EXCEPTIONS.has(c.id) && stt.languageCode) {
      const want = c.language_code.split("-")[0];
      const got = stt.languageCode.split("-")[0];
      if (want !== got) {
        findings.push({ rule: "language-mismatch", severity: "FAIL", message: `requested ${c.language_code}, detected ${stt.languageCode}` });
      }
    }
  }

  return { verdict: worst(findings, "PASS"), findings, wer, tagLeak };
}

/** Cross-case heuristics: shout should be louder than whisper; sad slower than happy. */
export function tagEffectWarnings(cases: CaseResult[]): { caseId: string; finding: Finding }[] {
  const out: { caseId: string; finding: Finding }[] = [];
  const byId = new Map(cases.map((c) => [c.caseId, c]));
  const shout = byId.get("tag-shout");
  const whisper = byId.get("tag-whisper");
  if (shout?.metrics && whisper?.metrics && whisper.metrics.rms > 0 && shout.metrics.rms < 1.5 * whisper.metrics.rms) {
    out.push({
      caseId: "tag-shout",
      finding: { rule: "tag-effect", severity: "WARN", message: `shout RMS ${shout.metrics.rms.toFixed(3)} is not 1.5x whisper RMS ${whisper.metrics.rms.toFixed(3)}` },
    });
  }
  const sad = byId.get("tag-sad");
  const happy = byId.get("tag-happy");
  if (sad?.metrics && happy?.metrics && sad.chars && happy.chars) {
    const sadRate = sad.chars / Math.max(sad.metrics.durationSec, 0.01);
    const happyRate = happy.chars / Math.max(happy.metrics.durationSec, 0.01);
    if (sadRate >= happyRate) {
      out.push({
        caseId: "tag-sad",
        finding: { rule: "tag-effect", severity: "WARN", message: `sad speaking rate ${sadRate.toFixed(1)} chars/s is not slower than happy ${happyRate.toFixed(1)} chars/s` },
      });
    }
  }
  return out;
}
