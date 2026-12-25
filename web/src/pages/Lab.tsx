import { useEffect, useMemo, useState } from "react";
import type { CaseResult, RunResult } from "../../../runner/types";
import { DictateMic } from "../components/DictateMic";
import { formatMs, verdictClass } from "../lib/format";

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
  const [serverUp, setServerUp] = useState<boolean | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [state, setState] = useState<RunState | null>(null);
  const [starting, setStarting] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => setServerUp(r.ok))
      .catch(() => setServerUp(false));
  }, []);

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
      <section className="panel">
        <h2>Local server not running</h2>
        <p className="muted">
          The Lab runs the suite on your machine so the API key never leaves it. Start the server with <code>npm run dev</code>{" "}
          and open <code>http://localhost:8787</code> (or run <code>npm run web:dev</code> for hot reload).
        </p>
      </section>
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
