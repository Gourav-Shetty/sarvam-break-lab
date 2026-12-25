import { useEffect, useMemo, useState } from "react";
import type { ChaosPublic, ImmunizedPublic } from "../lib/data";
import { audioUrl, loadChaos, loadShieldRules } from "../lib/data";
import { runShield } from "../lib/shield-client";
import type { ShieldRule } from "../../../runner/shield-core";
import { Waveform } from "../components/Waveform";
import { formatMs, verdictClass } from "../lib/format";

const DEFAULT_SHIELD_TEXT = '<break time="1s"/>**Listen** to ₹1,50,000 on SQL.';

function scoreTone(score: number): "bad" | "mid" | "good" {
  return score >= 35 ? "bad" : score >= 15 ? "mid" : "good";
}

function resolveAudio(src: string): string {
  return src.startsWith("/") || src.startsWith("http") ? src : audioUrl(src);
}

function WaveBadges({ result }: { result: ChaosPublic["nodes"][number]["result"] }) {
  return (
    <div className="wave-badges">
      <span className={`chip ${verdictClass(result.verdict)}`}>{result.verdict}</span>
      {result.wer !== undefined && <span className="badge">WER {result.wer.toFixed(2)}</span>}
      {result.metrics && result.metrics.maxStallSec > 0.8 && <span className="badge">stall {result.metrics.maxStallSec.toFixed(1)}s</span>}
      {result.metrics && result.metrics.clippingRatio > 0.001 && <span className="badge">clipping</span>}
      {result.findings.slice(0, 2).map((f, i) => (
        <span key={i} className="badge">{f.rule}</span>
      ))}
    </div>
  );
}

export function Chaos() {
  const [chaos, setChaos] = useState<ChaosPublic | null | undefined>(undefined);
  const [rules, setRules] = useState<ShieldRule[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shieldText, setShieldText] = useState(DEFAULT_SHIELD_TEXT);
  const [liveItem, setLiveItem] = useState<ImmunizedPublic | null>(null);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);

  useEffect(() => {
    loadChaos().then(setChaos).catch(() => setChaos(null));
    loadShieldRules().then(setRules).catch(() => setRules([]));
  }, []);

  const shieldResult = useMemo(() => runShield(shieldText, rules), [shieldText, rules]);

  if (chaos === undefined) {
    return (
      <section className="panel">
        <p className="muted">Loading ChaosVoice…</p>
      </section>
    );
  }
  if (chaos === null) {
    return (
      <section className="panel">
        <h2>No chaos run exported yet</h2>
        <p className="muted">
          Run <code>npm run chaos</code> and <code>npm run immunize</code> (or trigger the <strong>ChaosVoice fuzz</strong>{" "}
          workflow on GitHub), then <code>npm run export:site</code>.
        </p>
      </section>
    );
  }

  const generations = [...new Set(chaos.nodes.map((n) => n.generation))].sort((a, b) => a - b);
  const immunizedIds = new Set(chaos.immunized.map((i) => i.nodeId));
  const sortedNodes = [...chaos.nodes].sort((a, b) => b.score - a.score);
  const defaultNode = sortedNodes.find((n) => immunizedIds.has(n.id)) ?? sortedNodes[0];
  const selected = chaos.nodes.find((n) => n.id === selectedId) ?? defaultNode;
  const immunized = liveItem ?? chaos.immunized.find((i) => i.nodeId === selected?.id) ?? null;

  const immunizeLive = async () => {
    if (!selected) return;
    setLiveBusy(true);
    setLiveStatus(null);
    try {
      const res = await fetch("/api/immunize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: selected.id }),
      });
      const json = (await res.json()) as ImmunizedPublic & { error?: string };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setLiveItem(json);
      setLiveStatus("Healed live by 105B, verified with TTS + Saaras.");
    } catch (e: unknown) {
      setLiveStatus(`Live immunize needs the local server (npm run dev): ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLiveBusy(false);
    }
  };

  return (
    <div className="chaos">
      <section className="hero">
        <p className="eyebrow">Sarvam Year-End Hackathon · Beta Testers track</p>
        <h1>ChaosVoice</h1>
        <p className="lede">
          Break it, then heal it. An autonomous red-teaming fuzzer and a &lt;1ms deterministic preflight shield for{" "}
          <strong>Sarvam's latest TTS model</strong>. Offline, 105B mutates the worst prompts; Saaras + ffmpeg judge every clip;
          the healer compiles a safe JSON rule and proves the break score drops.
        </p>
        <p className="meta">Run {chaos.runId} · {chaos.nodes.length} nodes · {chaos.summary.breaks} breaks (score ≥ 35)</p>
      </section>

      <section className="stats" aria-label="Chaos summary">
        <div className="stat"><span className="stat-num">{chaos.summary.total}</span><span className="stat-label">nodes</span></div>
        <div className="stat fail"><span className="stat-num">{chaos.summary.breaks}</span><span className="stat-label">breaks</span></div>
        <div className="stat warn"><span className="stat-num">{chaos.summary.maxScore}</span><span className="stat-label">max score</span></div>
        <div className="stat"><span className="stat-num">{generations.length}</span><span className="stat-label">generations</span></div>
      </section>

      <section className="section">
        <h2>Attack Tree <span className="count">click a node to inspect</span></h2>
        <div className="tree">
          {generations.map((gen) => {
            const nodes = chaos.nodes.filter((n) => n.generation === gen).sort((a, b) => b.score - a.score);
            return (
              <div key={gen} className="tree-col">
                <h3 className="tree-head">{gen === 0 ? "Seeds" : `Gen ${gen}`} <span className="count">{nodes.length}</span></h3>
                {nodes.map((n) => (
                  <button
                    key={n.id}
                    className={`tree-node ${scoreTone(n.score)} ${n.id === selected?.id ? "selected" : ""}`}
                    onClick={() => {
                      setSelectedId(n.id);
                      setLiveItem(null);
                      setLiveStatus(null);
                    }}
                  >
                    <span className="tree-score">{n.score}</span>
                    <span className="tree-body">
                      <span className="tree-trap">
                        {immunizedIds.has(n.id) ? "⚡ " : ""}
                        {n.trap}
                      </span>
                      <span className="tree-text">{n.text}</span>
                    </span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      {selected && (
        <section className="section">
          <h2>Selected node <span className="count">{selected.id}</span></h2>
          <article className={`case-card ${verdictClass(selected.result.verdict)}`}>
            <div className="case-head">
              <span className={`chip ${verdictClass(selected.result.verdict)}`}>{selected.result.verdict}</span>
              <code className="case-id">{selected.id}</code>
              <span className="case-title">{selected.trap}</span>
              <span className="case-meta">score {selected.score} · {formatMs(selected.result.latencyMs)} · {selected.speaker}</span>
            </div>
            <p className="node-text">{selected.text}</p>
            {selected.result.findings.length > 0 && (
              <ul className="findings">
                {selected.result.findings.map((f, i) => (
                  <li key={i}><code>{f.rule}</code> {f.message}</li>
                ))}
              </ul>
            )}
            {selected.result.transcript && (
              <blockquote className="transcript">
                <span className="label">Transcript</span>
                {selected.result.transcript}
              </blockquote>
            )}
            <div className="case-foot">
              {selected.result.audioFile && <audio controls preload="none" src={resolveAudio(selected.result.audioFile)} />}
            </div>
          </article>

          <div className="immunize-panel">
            {immunized ? (
              (() => {
                const afterVerdict = immunized.after.result.verdict;
                const afterTone = afterVerdict === "PASS" ? "good" : afterVerdict === "WARN" ? "mid" : "bad";
                return (
                  <>
                    <div className="immunize-head">
                      <h3>
                        {immunized.rule ? (
                          <>⚡ Immunized <span className="count">{immunized.rule.id}</span></>
                        ) : (
                          <>✓ Covered by baseline shield <span className="count">{(immunized.coveredBy ?? []).join(", ")}</span></>
                        )}
                      </h3>
                      <span className={`immunize-score ${afterTone}`}>{immunized.before.score} → {immunized.after.score}</span>
                    </div>
                    {immunized.rule ? (
                      <pre className="rule-json">{JSON.stringify(immunized.rule, null, 2)}</pre>
                    ) : (
                      <p className="meta">
                        The baseline shield already fixes this break — no new auto rule was needed. Rules applied:{" "}
                        {(immunized.coveredBy ?? []).join(", ") || "none"}.
                      </p>
                    )}
                    <p className="meta">
                      shield() ran in {immunized.elapsedMs.toFixed(2)}ms · {immunized.chunks.length} chunk(s) ·{" "}
                      {immunized.applied.map((a) => a.ruleId).join(", ") || "no rules applied"}
                    </p>
                    <div className="dual-wave">
                      <div className="wave-card bad">
                        <div className="wave-title">Unshielded <span>score {immunized.before.score}</span></div>
                        <WaveBadges result={immunized.before.result} />
                        <Waveform peaks={immunized.before.peaks} leadingSilenceSec={immunized.before.result.metrics?.leadingSilenceSec} durationSec={immunized.before.result.metrics?.durationSec} tone="bad" />
                        {immunized.before.result.audioFile && <audio controls preload="none" src={resolveAudio(immunized.before.result.audioFile)} />}
                      </div>
                      <div className={`wave-card ${afterTone}`}>
                        <div className="wave-title">Shielded <span>score {immunized.after.score}</span></div>
                        <WaveBadges result={immunized.after.result} />
                        <Waveform peaks={immunized.after.peaks} leadingSilenceSec={immunized.after.result.metrics?.leadingSilenceSec} durationSec={immunized.after.result.metrics?.durationSec} tone={afterTone === "good" ? "good" : "bad"} />
                        {immunized.after.result.audioFile && <audio controls preload="none" src={resolveAudio(immunized.after.result.audioFile)} />}
                      </div>
                    </div>
                  </>
                );
              })()
            ) : (
              <>
                <div className="immunize-head">
                  <h3>⚡ Immunize</h3>
                  <button className="btn primary" onClick={immunizeLive} disabled={liveBusy}>
                    {liveBusy ? "Healing…" : "Immunize live"}
                  </button>
                </div>
                <p className="muted">
                  No precomputed rule for this node. On the static site, immunized examples are pre-cached; run{" "}
                  <code>npm run dev</code> for live healing.
                </p>
                {liveStatus && <p className="meta">{liveStatus}</p>}
              </>
            )}
          </div>
        </section>
      )}

      <section className="section">
        <h2>Shield Playground <span className="count">runs in your browser · no backend</span></h2>
        <div className="playground">
          <label className="playground-label">
            Input text
            <textarea value={shieldText} onChange={(e) => setShieldText(e.target.value)} rows={4} spellCheck={false} />
          </label>
          <div className="playground-out">
            <div className="playground-row">
              <span className="label">Shielded</span>
              <span className="playground-ms">{shieldResult.elapsedMs.toFixed(2)}ms</span>
            </div>
            <pre className="shielded-text">{shieldResult.text || "(empty)"}</pre>
            <p className="meta">
              {shieldResult.chunks.length} chunk(s) · {shieldResult.applied.length} rule(s) applied
            </p>
            {shieldResult.chunks.length > 1 && (
              <ol className="chunk-list">
                {shieldResult.chunks.map((c, i) => (
                  <li key={i}><span className="label">chunk {i + 1} · {c.length} chars</span>{c}</li>
                ))}
              </ol>
            )}
            {shieldResult.applied.length > 0 && (
              <ul className="applied-list">
                {shieldResult.applied.map((a, i) => (
                  <li key={i}><code>{a.ruleId}</code> {a.description}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
