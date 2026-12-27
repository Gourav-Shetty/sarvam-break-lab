import { useEffect, useMemo, useState } from "react";
import type { CaseResult, RunResult } from "../../../runner/types";
import type { ProxyMetricsSummary } from "../../../server/metrics";
import { DictateMic } from "../components/DictateMic";
import { formatMs, verdictClass } from "../lib/format";
import { hasLocalApi } from "../lib/runtime";

interface RunState {
  status: "running" | "done" | "error";
  done: number;
  total: number;
  run?: RunResult;
  error?: string;
}

function audioSrc(c: CaseResult): string | null {
  if (!c.audioFile) return null;
  const parts = c.audioFile.split("/");
  if (parts.length !== 3) return null;
  return `/api/audio/${parts[1]}/${parts[2]}`;
}

export function Lab() {
  // Only the local server (8787) and the Vite dev proxy (5173) have /api — the static Pages deploy does not.
  const [serverUp, setServerUp] = useState<boolean | null>(() => (hasLocalApi() ? null : false));
  const [storeId, setStoreId] = useState<string | null>(null);
  const [state, setState] = useState<RunState | null>(null);
  const [starting, setStarting] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ProxyMetricsSummary | null>(null);

  const loadMetrics = () => {
    fetch("/api/metrics")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setMetrics(j as ProxyMetricsSummary | null))
      .catch(() => setMetrics(null));
  };

  useEffect(() => {
    if (!hasLocalApi()) return;
    fetch("/api/health")
      .then((r) => setServerUp(r.ok))
      .catch(() => setServerUp(false));
  }, []);

  useEffect(() => {
    if (serverUp === true) loadMetrics();
  }, [serverUp]);

  useEffect(() => {
    if (!storeId) return;
    let stop = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/runs/${storeId}`);
        const json = (await res.json()) as RunState;
        if (stop) return;
        setState(json);
        if (json.status === "running") setTimeout(poll, 800);
      } catch (e: unknown) {
        if (!stop) setError(e instanceof Error ? e.message : String(e));
      }
    };
    poll();
    return () => {
      stop = true;
    };
  }, [storeId]);

  const startRun = async () => {
    setStarting(true);
    setError(null);
    setState(null);
    setReviewIndex(0);
    try {
      const res = await fetch("/api/runs", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const json = (await res.json()) as { runId?: string; error?: string };
      if (!res.ok || !json.runId) throw new Error(json.error ?? `HTTP ${res.status}`);
      setStoreId(json.runId);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };

  const review = async (caseId: string, verdict: "confirmed" | "rejected" | null) => {
    if (!storeId) return;
    try {
      const res = await fetch(`/api/runs/${storeId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId, verdict }),
      });
      if (res.ok) {
        const json = (await res.json()) as { case: CaseResult };
        setState((prev) =>
          prev && prev.run
            ? { ...prev, run: { ...prev.run, cases: prev.run.cases.map((c) => (c.caseId === caseId ? json.case : c)) } }
            : prev,
        );
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setReviewIndex((i) => i + 1);
  };

  const shortlist = useMemo(() => {
    if (!state?.run) return [];
    return state.run.cases.filter((c) => c.dimension === "tag-adherence" || c.verdict !== "PASS").slice(0, 24);
  }, [state?.run]);

  if (serverUp === false) {
    return (
      <div className="lab">
        <section className="hero">
          <p className="eyebrow">Local runner</p>
          <h1>Lab</h1>
          <p className="lede">
            The Lab runs the 67-case suite against Sarvam's latest TTS model on your machine, so your API key never
            leaves it. The full runner needs the local server — the deterministic shield already runs here in your
            browser.
          </p>
        </section>
        <div className="why-grid">
          <div className="why-card">
            <h3>Try the shield now — no install</h3>
            <p>
              The <a href="#/chaos">Shield Playground</a> on the Chaos tab runs the same <code>shield()</code> engine in your
              browser: pick a real break or paste your own text and see the healed text, the rules applied and the
              elapsed time. The <a href="#/board">Break Board</a> and <a href="#/ecosystem">Ecosystem</a> tabs show
              the full committed runs.
            </p>
          </div>
          <div className="why-card">
            <h3>Run the full Lab locally</h3>
            <ol>
              <li><code>git clone https://github.com/Gourav-Shetty/sarvam-break-lab</code> and <code>cd sarvam-break-lab</code></li>
              <li><code>npm install</code>; copy <code>.env.example</code> to <code>.env</code> and fill in your keys</li>
              <li><code>npm run dev</code> → open <code>http://localhost:8787/sarvam-break-lab/#/lab</code></li>
            </ol>
          </div>
        </div>
        <section className="section">
          <h2>What the local Lab adds</h2>
          <ul className="limits-list">
            <li><strong>Run the suite</strong> — 67 Break Board cases against the early-access model, verdicts landing as they finish.</li>
            <li><strong>Review</strong> — spot-check the subjective calls with your own ears: confirm, reject or skip each one.</li>
            <li><strong>Dictate mic</strong> — record a line and compare Saaras with Dictate side by side.</li>
            <li><strong>Immunize live</strong> — let 105B heal any node and prove the fix with a fresh TTS + Saaras pass.</li>
          </ul>
          <p className="meta">
            Setup steps are in the{" "}
            <a href="https://github.com/Gourav-Shetty/sarvam-break-lab#quick-start" target="_blank" rel="noreferrer">README ↗</a>{" "}
            · <a href="https://youtu.be/ZlSAupb2uJo" target="_blank" rel="noreferrer">67 s film ↗</a> ·{" "}
            <a href="https://github.com/Gourav-Shetty/sarvam-break-lab" target="_blank" rel="noreferrer">GitHub ↗</a>
          </p>
        </section>
      </div>
    );
  }

  const running = state?.status === "running";
  const current = shortlist[reviewIndex];
  const pct = state && state.total > 0 ? Math.round((state.done / state.total) * 100) : 0;

  return (
    <div className="lab">
      <section className="hero">
        <p className="eyebrow">Local runner</p>
        <h1>Lab</h1>
        <p className="lede">
          Run the 67-case suite against the early-access model, watch verdicts land, then spot-check the subjective calls with
          your own ears. Everything here talks to the local server; nothing is exposed publicly.
        </p>
      </section>

      <section className="section">
        <h2>
          Shield telemetry <span className="count">local /v1/audio/speech proxy · in-memory</span>
          <button type="button" className="btn ghost btn-xs" onClick={loadMetrics}>Refresh</button>
        </h2>
        {!metrics || metrics.requests === 0 ? (
          <p className="muted">
            No proxy requests yet. Send one to <code>POST http://localhost:8787/v1/audio/speech</code> (see the Method tab) and
            refresh — requests, rules applied and shield time show up here. No prompt text is stored.
          </p>
        ) : (
          <>
            <section className="stats" aria-label="Proxy telemetry">
              <div className="stat"><span className="stat-num">{metrics.requests}</span><span className="stat-label">requests</span></div>
              <div className="stat"><span className="stat-num">{metrics.rulesApplied}</span><span className="stat-label">rules applied</span></div>
              <div className="stat"><span className="stat-num">{metrics.shieldMsP50}ms</span><span className="stat-label">shield p50</span></div>
              <div className="stat"><span className="stat-num">{metrics.shieldMsP95}ms</span><span className="stat-label">shield p95</span></div>
            </section>
            <p className="meta">
              {metrics.ok} ok · {metrics.errors} errors · avg {metrics.avgRulesPerRequest} rules/request · {metrics.chunks} chunks ·{" "}
              {metrics.fallbacks} fallbacks
            </p>
            <div className="table-wrap">
              <table className="cases-table">
                <thead>
                  <tr><th>Time</th><th>Status</th><th>Rules</th><th>Shield ms</th><th>Chunks</th><th>Fallbacks</th></tr>
                </thead>
                <tbody>
                  {metrics.last.map((m, i) => (
                    <tr key={i}>
                      <td>{new Date(m.at).toLocaleTimeString("en-IN")}</td>
                      <td><span className={`chip ${m.status < 300 ? "pass" : "fail"}`}>{m.status}</span></td>
                      <td>{m.rulesApplied}</td>
                      <td>{m.shieldMs.toFixed(2)}</td>
                      <td>{m.chunks}</td>
                      <td>{m.fallbacks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <DictateMic />

      <section className="lab-controls">
        <button className="btn primary" onClick={startRun} disabled={starting || running}>
          {running ? "Running…" : starting ? "Starting…" : "Run suite"}
        </button>
        {state && (
          <div className="progress-wrap">
            <div className="progress"><span style={{ width: `${pct}%` }} /></div>
            <span className="progress-text">
              {state.status === "done" ? `Done — ${state.done} cases` : state.status === "error" ? `Error: ${state.error}` : `${state.done} / ${state.total || "…"} cases`}
            </span>
          </div>
        )}
        {error && <span className="error-text">{error}</span>}
      </section>

      {state?.run && (
        <>
          <section className="section">
            <h2>Cases <span className="count">{state.run.cases.length}</span></h2>
            <div className="table-wrap">
              <table className="cases-table">
                <thead>
                  <tr><th>Case</th><th>Dimension</th><th>Verdict</th><th>Latency</th><th>Findings</th><th>Human</th></tr>
                </thead>
                <tbody>
                  {state.run.cases.map((c) => (
                    <tr key={c.caseId}>
                      <td><code>{c.caseId}</code></td>
                      <td>{c.dimension}</td>
                      <td><span className={`chip ${verdictClass(c.verdict)}`}>{c.verdict}</span></td>
                      <td>{formatMs(c.latencyMs)}</td>
                      <td>{c.findings.map((f) => f.rule).join(", ") || "—"}</td>
                      <td>{c.humanVerdict ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="section">
            <h2>Review <span className="count">{Math.min(reviewIndex, shortlist.length)} / {shortlist.length}</span></h2>
            {!current ? (
              <p className="muted">Review complete — {shortlist.length} cases spot-checked.</p>
            ) : (
              <article className={`case-card ${verdictClass(current.verdict)}`}>
                <div className="case-head">
                  <span className={`chip ${verdictClass(current.verdict)}`}>{current.verdict}</span>
                  <code className="case-id">{current.caseId}</code>
                  <span className="case-title">{current.title}</span>
                  <span className="case-meta">{current.dimension} · {formatMs(current.latencyMs)}</span>
                </div>
                {current.findings.length > 0 && (
                  <ul className="findings">
                    {current.findings.map((f, i) => <li key={i}><code>{f.rule}</code> {f.message}</li>)}
                  </ul>
                )}
                {current.transcript && (
                  <blockquote className="transcript">
                    <span className="label">Transcript</span>
                    {current.transcript}
                  </blockquote>
                )}
                <div className="case-foot">
                  {audioSrc(current) && <audio controls preload="auto" src={audioSrc(current)!} />}
                </div>
                <div className="review-actions">
                  <button className="btn confirm" onClick={() => review(current.caseId, "confirmed")}>Confirmed</button>
                  <button className="btn reject" onClick={() => review(current.caseId, "rejected")}>Not confirmed</button>
                  <button className="btn ghost" onClick={() => review(current.caseId, null)}>Skip</button>
                </div>
              </article>
            )}
          </section>
        </>
      )}
    </div>
  );
}
