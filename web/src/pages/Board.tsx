import { useEffect, useMemo, useState } from "react";
import type { BaselinePublic, BoardData, ChaosPublic } from "../lib/data";
import { audioUrl, loadBaseline, loadBoard, loadChaos } from "../lib/data";
import { formatDate, formatMs, formatPct, verdictClass } from "../lib/format";
import { RunTable } from "../components/RunTable";
import { NodeDrawer } from "../components/NodeDrawer";
import type { CaseResult, Dimension } from "../../../runner/types";

const DIMENSIONS: Dimension[] = ["tag-adherence", "tag-mechanics", "languages", "limits", "voices", "settings"];
const DIM_LABEL: Record<Dimension, string> = {
  "tag-adherence": "Tag adherence",
  "tag-mechanics": "Tag mechanics",
  languages: "Languages & scripts",
  limits: "Limits & edge inputs",
  voices: "Voices",
  settings: "Settings",
  mutations: "Evolved mutations",
};

function CaseCard({ c }: { c: CaseResult }) {
  return (
    <article className={`case-card ${verdictClass(c.verdict)}`}>
      <div className="case-head">
        <span className={`chip ${verdictClass(c.verdict)}`}>{c.verdict}</span>
        <code className="case-id">{c.caseId}</code>
        <span className="case-title">{c.title}</span>
        <span className="case-meta">{DIM_LABEL[c.dimension] ?? c.dimension} · {formatMs(c.latencyMs)} · HTTP {c.status}</span>
      </div>
      {c.findings.length > 0 && (
        <ul className="findings">
          {c.findings.map((f, i) => (
            <li key={i}>
              <code>{f.rule}</code> {f.message}
            </li>
          ))}
        </ul>
      )}
      {c.transcript && (
        <blockquote className="transcript">
          <span className="label">Transcript</span>
          {c.transcript}
        </blockquote>
      )}
      <div className="case-foot">
        {c.audioFile && <audio controls preload="none" src={audioUrl(c.audioFile)} />}
        {c.humanVerdict && (
          <span className={`human-badge ${c.humanVerdict}`}>
            human: {c.humanVerdict === "confirmed" ? "confirmed" : "not confirmed"}
          </span>
        )}
      </div>
    </article>
  );
}

export function Board() {
  const [data, setData] = useState<BoardData | null>(null);
  const [baseline, setBaseline] = useState<BaselinePublic | null>(null);
  const [chaos, setChaos] = useState<ChaosPublic | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dim, setDim] = useState<string>("all");
  const [verdict, setVerdict] = useState<string>("all");

  useEffect(() => {
    loadBoard()
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    loadBaseline().then(setBaseline).catch(() => setBaseline(null));
    loadChaos().then(setChaos).catch(() => setChaos(null));
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.cases.filter((c) => (dim === "all" || c.dimension === dim) && (verdict === "all" || c.verdict === verdict));
  }, [data, dim, verdict]);

  if (error) {
    return (
      <section className="panel">
        <h2>No run exported yet</h2>
        <p>{error}</p>
        <p className="muted">Run <code>npm run run:suite</code>, then <code>npm run export:site</code>.</p>
      </section>
    );
  }
  if (!data) return <section className="panel"><p className="muted">Loading the Break Board…</p></section>;

  const s = data.summary;
  const passRate = s.total ? s.pass / s.total : 0;
  const fails = filtered.filter((c) => c.verdict === "FAIL");
  const warns = filtered.filter((c) => c.verdict === "WARN");

  return (
    <div className="board">
      <section className="hero">
        <p className="eyebrow">Sarvam Year-End Hackathon · Beta Testers track</p>
        <h1>Sarvam's latest TTS model — Break Board</h1>
        <p className="lede">
          We pointed a {s.total}-case adversarial suite at the early-access model: tags, tag mechanics, languages, limits,
          voices and settings. Every failure below has a clip, a transcript and the rule that fired.
        </p>
        <p className="meta">Run {data.runId} · {formatDate(data.startedAt)} · suite v{data.suiteVersion}</p>
      </section>

      <section className="stats" aria-label="Summary">
        <div className="stat pass">
          <span className="stat-num">{s.pass}</span>
          <span className="stat-label">PASS</span>
        </div>
        <div className="stat warn">
          <span className="stat-num">{s.warn}</span>
          <span className="stat-label">WARN</span>
        </div>
        <div className="stat fail">
          <span className="stat-num">{s.fail}</span>
          <span className="stat-label">FAIL</span>
        </div>
        <div className="stat">
          <span className="stat-num">{formatPct(passRate)}</span>
          <span className="stat-label">pass rate</span>
        </div>
      </section>

      <section className="dims" aria-label="By dimension">
        {DIMENSIONS.map((d) => {
          const x = s.byDimension[d] ?? { total: 0, pass: 0, warn: 0, fail: 0 };
          const rate = x.total ? x.pass / x.total : 0;
          return (
            <div key={d} className="dim-card">
              <div className="dim-top">
                <span className="dim-name">{DIM_LABEL[d]}</span>
                <span className="dim-rate">{formatPct(rate)}</span>
              </div>
              <div className="bar" aria-hidden="true">
                <span className="bar-pass" style={{ width: `${(x.pass / Math.max(x.total, 1)) * 100}%` }} />
                <span className="bar-warn" style={{ width: `${(x.warn / Math.max(x.total, 1)) * 100}%` }} />
                <span className="bar-fail" style={{ width: `${(x.fail / Math.max(x.total, 1)) * 100}%` }} />
              </div>
              <div className="dim-counts">
                <span>{x.pass} pass</span>
                <span>{x.warn} warn</span>
                <span>{x.fail} fail</span>
              </div>
            </div>
          );
        })}
      </section>

      <section className="latency" aria-label="Latency">
        <div><span className="label">p50</span><strong>{formatMs(s.latency.p50)}</strong></div>
        <div><span className="label">p95</span><strong>{formatMs(s.latency.p95)}</strong></div>
        <div><span className="label">max</span><strong>{formatMs(s.latency.max)}</strong></div>
        <div className="latency-note">Latency is the TTS call only; cached clips keep their original timing.</div>
      </section>

      {baseline && (
        <section className="section">
          <h2>Baseline comparison <span className="count">Sarvam's latest TTS model vs {baseline.model}</span></h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Metric</th><th>Sarvam's latest TTS model</th><th>{baseline.model}</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>Pass / Warn / Fail</td>
                  <td>{s.pass} / {s.warn} / {s.fail}</td>
                  <td>{baseline.summary.pass} / {baseline.summary.warn} / {baseline.summary.fail}</td>
                </tr>
                <tr>
                  <td>Latency p50 / p95 / max</td>
                  <td>{formatMs(s.latency.p50)} / {formatMs(s.latency.p95)} / {formatMs(s.latency.max)}</td>
                  <td>{formatMs(baseline.summary.latency.p50)} / {formatMs(baseline.summary.latency.p95)} / {formatMs(baseline.summary.latency.max)}</td>
                </tr>
                {DIMENSIONS.map((d) => {
                  const a = s.byDimension[d] ?? { total: 0, pass: 0 };
                  const b = baseline.summary.byDimension[d] ?? { total: 0, pass: 0 };
                  return (
                    <tr key={d}>
                      <td>{DIM_LABEL[d]}</td>
                      <td>{a.pass}/{a.total} pass</td>
                      <td>{b.pass}/{b.total} pass</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted">
            Same 67-case suite, same voices, same judge. The early-access model's tag handling is dramatically better; the
            public Flash baseline is faster.
          </p>
        </section>
      )}

      {chaos && chaos.nodes.length > 0 && (
        <section className="section">
          <h2>Runs <span className="count">{chaos.nodes.length} chaos probes · click play to audition</span></h2>
          <RunTable
            nodes={[...chaos.nodes].sort((a, b) => b.score - a.score)}
            selectedId={selectedRunId}
            onSelect={(id) => {
              setSelectedRunId(id);
              setDrawerOpen(true);
            }}
          />
        </section>
      )}

      <section className="filters" aria-label="Filters">
        <label>
          Dimension
          <select value={dim} onChange={(e) => setDim(e.target.value)}>
            <option value="all">All dimensions</option>
            {DIMENSIONS.map((d) => (
              <option key={d} value={d}>{DIM_LABEL[d]}</option>
            ))}
          </select>
        </label>
        <label>
          Verdict
          <select value={verdict} onChange={(e) => setVerdict(e.target.value)}>
            <option value="all">All verdicts</option>
            <option value="FAIL">FAIL</option>
            <option value="WARN">WARN</option>
            <option value="PASS">PASS</option>
          </select>
        </label>
        <span className="filter-count">{filtered.length} of {s.total} cases</span>
      </section>

      <section className="section">
        <h2>Worst offenders <span className="count">{fails.length} FAIL</span></h2>
        {fails.length === 0 ? <p className="muted">No FAIL cases match these filters.</p> : fails.map((c) => <CaseCard key={c.caseId} c={c} />)}
      </section>

      <section className="section">
        <h2>Warnings <span className="count">{warns.length} WARN</span></h2>
        {warns.length === 0 ? <p className="muted">No WARN cases match these filters.</p> : warns.map((c) => <CaseCard key={c.caseId} c={c} />)}
      </section>

      <section className="section">
        <h2>All cases</h2>
        <div className="table-wrap">
          <table className="cases-table">
            <thead>
              <tr><th>Case</th><th>Dimension</th><th>Verdict</th><th>Latency</th><th>Findings</th></tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.caseId}>
                  <td><code>{c.caseId}</code></td>
                  <td>{DIM_LABEL[c.dimension] ?? c.dimension}</td>
                  <td><span className={`chip ${verdictClass(c.verdict)}`}>{c.verdict}</span></td>
                  <td>{formatMs(c.latencyMs)}</td>
                  <td>{c.findings.map((f) => f.rule).join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <NodeDrawer
        node={drawerOpen ? chaos?.nodes.find((n) => n.id === selectedRunId) ?? null : null}
        immunized={chaos?.immunized.find((i) => i.nodeId === selectedRunId) ?? null}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
