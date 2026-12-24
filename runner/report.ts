import type { CaseResult, RunResult } from "./types";

export interface ReportMeta {
  name?: string;
  email?: string;
  team?: string;
  project?: string;
  repoUrl?: string;
}

function pct(part: number, total: number): string {
  return total === 0 ? "0%" : `${Math.round((part / total) * 100)}%`;
}

function caseLine(c: CaseResult): string {
  const rules = c.findings.map((f) => `${f.rule}: ${f.message}`).join("; ");
  const transcript = c.transcript ? ` | transcript: "${c.transcript.slice(0, 140)}"` : "";
  const req = c.requestId ? ` | request_id: ${c.requestId}` : "";
  return `- **${c.caseId}** (${c.title}) — ${rules}${req}${transcript}`;
}

export function buildFeedbackReport(run: RunResult, meta: ReportMeta = {}): { markdown: string; json: object } {
  const s = run.summary;
  const fails = run.cases.filter((c) => c.verdict === "FAIL");
  const warns = run.cases.filter((c) => c.verdict === "WARN");
  const tagCases = run.cases.filter((c) => c.dimension === "tag-adherence");
  const delighted = run.cases.filter((c) => c.verdict === "PASS" && ["tag-adherence", "languages", "settings"].includes(c.dimension));

  const lines: string[] = [];
  lines.push("# Sarvam Break Lab — Feedback Report");
  lines.push("");
  lines.push(`Run: ${run.runId} · Suite v${run.suiteVersion} · ${run.startedAt}`);
  lines.push("");
  lines.push("## Paste-ready summary");
  lines.push("");
  lines.push(`- **Full Name:** ${meta.name ?? ""}`);
  lines.push(`- **Email Address:** ${meta.email ?? ""}`);
  lines.push(`- **Team Name:** ${meta.team ?? ""}`);
  lines.push("- **Hackathon Name:** Sarvam Year-End Hackathon 2026");
  lines.push(`- **Project Name:** ${meta.project ?? "Sarvam Break Lab"}`);
  lines.push(`- **Project Description / GitHub or Demo URL:** ${meta.repoUrl ?? ""}`);
  lines.push("");
  lines.push(
    `We stress-tested Sarvam's latest TTS model with a ${s.total}-case adversarial suite across tags, tag mechanics, languages, limits, voices and settings. Result: ${s.pass} PASS, ${s.warn} WARN, ${s.fail} FAIL. The most useful failures are listed below with request IDs and transcripts.`,
  );
  lines.push("");
  lines.push("## What we tested");
  lines.push("");
  lines.push(`- Suite version: ${run.suiteVersion}`);
  lines.push(`- Total cases: ${s.total} — ${s.pass} PASS (${pct(s.pass, s.total)}), ${s.warn} WARN, ${s.fail} FAIL`);
  lines.push(`- Latency: p50 ${s.latency.p50}ms, p95 ${s.latency.p95}ms, max ${s.latency.max}ms`);
  lines.push("");
  lines.push("| Dimension | Total | Pass | Warn | Fail |");
  lines.push("| --- | ---: | ---: | ---: | ---: |");
  for (const [dim, d] of Object.entries(s.byDimension)) {
    lines.push(`| ${dim} | ${d.total} | ${d.pass} | ${d.warn} | ${d.fail} |`);
  }
  lines.push("");
  lines.push("## What broke");
  lines.push("");
  if (fails.length === 0) lines.push("No FAIL cases in this run.");
  for (const c of fails) lines.push(caseLine(c));
  lines.push("");
  lines.push("## Warnings");
  lines.push("");
  if (warns.length === 0) lines.push("No WARN cases in this run.");
  for (const c of warns) lines.push(caseLine(c));
  lines.push("");
  lines.push("## Tag reliability");
  lines.push("");
  lines.push("| Tag | Verdict | Latency | Findings |");
  lines.push("| --- | --- | ---: | --- |");
  for (const c of tagCases) {
    lines.push(`| ${c.caseId.replace(/^tag-/, "")} | ${c.verdict} | ${c.latencyMs}ms | ${c.findings.map((f) => f.rule).join(", ") || "—"} |`);
  }
  lines.push("");
  lines.push("## What we'd fix first");
  lines.push("");
  const top = [...fails].sort((a, b) => b.findings.length - a.findings.length).slice(0, 5);
  if (top.length === 0) lines.push("Nothing critical in this run.");
  for (const c of top) lines.push(`- ${c.caseId}: ${c.findings.map((f) => `${f.rule} (${f.message})`).join("; ")}`);
  lines.push("");
  lines.push("## What delighted us");
  lines.push("");
  for (const c of delighted.slice(0, 8)) lines.push(`- ${c.caseId} (${c.title}) — PASS in ${c.latencyMs}ms`);
  lines.push("");
  lines.push("## Notes on method");
  lines.push("");
  lines.push("- Automated verdicts: API warnings, Saaras STT round-trip (tag leakage, WER, language), audio metrics (duration, RMS, clipping, silence), latency.");
  lines.push("- WER is skipped for normalisation cases (dates, currency, URLs, emoji, repeated characters) and romanised Hindi.");
  lines.push("- STT is skipped for clips longer than 29s (Saaras REST limit is 30s).");
  lines.push("- Every failure is evidence, not proof: clips and transcripts are attached in the Break Board.");
  lines.push("");

  return { markdown: lines.join("\n"), json: { meta, run } };
}
