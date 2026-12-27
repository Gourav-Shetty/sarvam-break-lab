import { useEffect, useMemo, useState } from "react";
import type { ChaosPublic, ImmunizedPublic, MultilingualPublic } from "../lib/data";
import { audioUrl, loadChaos, loadMultilingual, loadShieldRules } from "../lib/data";
import { runShield } from "../lib/shield-client";
import type { ShieldRule } from "../../../runner/shield-core";
import { Waveform } from "../components/Waveform";
import { SeverityCards, nodeSeverity, type Severity } from "../components/SeverityCards";
import { AttackFlow } from "../components/AttackFlow";
import { NodeDrawer } from "../components/NodeDrawer";
import { PreRequestCheckCard } from "../components/PreRequestCheckCard";
import { formatMs, verdictClass } from "../lib/format";
import { hasLocalApi } from "../lib/runtime";

const DEFAULT_SHIELD_TEXT = '<break time="1s"/>**Listen** to ₹1,50,000 on SQL.';

const SHIELD_EXAMPLES = [
  { label: "SSML + Markdown + INR + SQL", text: '<break time="1s"/>**Listen** to ₹1,50,000 on SQL.' },
  { label: "Closed sound tag", text: "[/LAUGH] That was close." },
  { label: "Devanagari tag", text: "<खुश>आप आ गए!" },
  { label: "Long text → chunks", text: "The last train leaves the station at midnight and the platform is quiet. ".repeat(8).trim() },
];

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
  const [multilingual, setMultilingual] = useState<MultilingualPublic | null>(null);
  const [rules, setRules] = useState<ShieldRule[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<Severity | null>(null);
  const [shieldText, setShieldText] = useState(DEFAULT_SHIELD_TEXT);
  const [disabledRuleIds, setDisabledRuleIds] = useState<Record<string, boolean>>({});
  const [liveItem, setLiveItem] = useState<ImmunizedPublic | null>(null);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);
  const liveApi = hasLocalApi();

  useEffect(() => {
    loadChaos().then(setChaos).catch(() => setChaos(null));
    loadMultilingual().then(setMultilingual).catch(() => setMultilingual(null));
    loadShieldRules().then(setRules).catch(() => setRules([]));
  }, []);

  const activeRules = useMemo(
    () => rules.filter((r) => !disabledRuleIds[r.id]),
    [rules, disabledRuleIds],
  );
  const disabledList = useMemo(
    () => Object.entries(disabledRuleIds).filter(([, off]) => off).map(([id]) => id),
    [disabledRuleIds],
  );
  const shieldResult = useMemo(() => runShield(shieldText, activeRules), [shieldText, activeRules]);
  const breaks = useMemo(
    () => (chaos ? chaos.nodes.filter((n) => n.score >= 35).sort((a, b) => b.score - a.score) : []),
    [chaos],
  );
  const loadedBreak = breaks.find((n) => n.text === shieldText) ?? null;
  const loadedImmunized = loadedBreak ? chaos?.immunized.find((i) => i.nodeId === loadedBreak.id) ?? null : null;
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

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
  const visibleNodes = severityFilter
    ? chaos.nodes.filter((n) => nodeSeverity(n) === severityFilter)
    : chaos.nodes;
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
        <div className="lifecycle-strip" aria-label="ChaosVoice lifecycle">
          <span className="lifecycle-chip"><i style={{ background: "var(--stage-chaos)" }} />Fuzzing · <strong>ChaosLoop</strong></span>
          <span className="lifecycle-chip"><i style={{ background: "var(--stage-heal)" }} />Immunizing · <strong>HealSwarm</strong></span>
          <span className="lifecycle-chip"><i style={{ background: "var(--stage-shield)" }} />Shielding · <strong>ShieldTrace</strong></span>
        </div>
        <p className="meta">
          Run {chaos.runId} · {chaos.nodes.length} nodes · {chaos.summary.breaks} breaks (score ≥ 35) ·{" "}
          <a href="#/ecosystem">Ecosystem pass: Document AI, Dictate, dubbing, critic →</a> ·{" "}
          <a href="https://youtu.be/ZlSAupb2uJo" target="_blank" rel="noreferrer">67 s film ↗</a> ·{" "}
          <a href="https://github.com/Gourav-Shetty/sarvam-break-lab" target="_blank" rel="noreferrer">GitHub ↗</a>
        </p>
      </section>

      <section className="stats" aria-label="Chaos summary">
        <div className="stat"><span className="stat-num">{chaos.summary.total}</span><span className="stat-label">nodes</span></div>
        <div className="stat fail"><span className="stat-num">{chaos.summary.breaks}</span><span className="stat-label">breaks</span></div>
        <div className="stat warn"><span className="stat-num">{chaos.summary.maxScore}</span><span className="stat-label">max score</span></div>
        <div className="stat"><span className="stat-num">{generations.length}</span><span className="stat-label">generations</span></div>
      </section>

      <section className="why-grid">
        <div className="why-card">
          <h3>Why it matters</h3>
          <p>
            Recorded audio ships in batches — audiobooks, IVR prompts, e-learning modules. One clip that reads markup
            aloud, drops a word or stalls can ruin a batch of five hundred. ChaosVoice finds those breaks offline and
            compiles a deterministic fix that runs before synthesis.
          </p>
        </div>
        <div className="why-card">
          <h3>How to use it in 3 steps</h3>
          <ol>
            <li><strong>Pick a red node</strong> in the Attack Tree — that's a break the fuzzer found.</li>
            <li><strong>Hear the break</strong> — the unshielded clip, transcript and findings.</li>
            <li><strong>See the shield heal it</strong> — before/after waveforms, the rules applied, and the score drop.</li>
          </ol>
          <p className="why-jump">
            Jump to{" "}
            <button type="button" className="link-btn" onClick={() => jump("attack-tree")}>Attack Tree</button> ·{" "}
            <button type="button" className="link-btn" onClick={() => jump("selected-node")}>Selected node</button> ·{" "}
            <button type="button" className="link-btn" onClick={() => jump("playground")}>Shield Playground</button>
          </p>
        </div>
      </section>

      <section className="section">
        <h2>Severity breakdown <span className="count">click a card to filter breaks</span></h2>
        <SeverityCards nodes={chaos.nodes} active={severityFilter} onToggle={setSeverityFilter} />
        <AttackFlow nodes={chaos.nodes} />
      </section>

      <section className="section" id="attack-tree">
        <h2>
          Attack Tree{" "}
          <span className="count">
            {severityFilter ? `showing ${visibleNodes.length} ${severityFilter} nodes` : "click a node to inspect"}
          </span>
          {severityFilter && (
            <button type="button" className="btn ghost btn-xs" onClick={() => setSeverityFilter(null)}>
              Clear filter
            </button>
          )}
        </h2>
        <div className="tree">
          {generations.map((gen) => {
            const nodes = visibleNodes.filter((n) => n.generation === gen).sort((a, b) => b.score - a.score);
            return (
              <div key={gen} className="tree-col">
                <h3 className="tree-head">{gen === 0 ? "Seeds" : `Gen ${gen}`} <span className="count">{nodes.length}</span></h3>
                {nodes.length === 0 ? (
                  <p className="muted tree-empty">No {severityFilter} nodes</p>
                ) : (
                  nodes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className={`tree-node ${scoreTone(n.score)} ${n.id === selected?.id ? "selected" : ""}`}
                      aria-pressed={n.id === selected?.id}
                      onClick={() => {
                        setSelectedId(n.id);
                        setDrawerOpen(true);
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
                  ))
                )}
              </div>
            );
          })}
        </div>
      </section>

      {selected && (
        <section className="section" id="selected-node">
          <h2>Selected node <span className="count">{selected.id}</span></h2>
          <article className={`case-card ${verdictClass(selected.result.verdict)}`}>
            <div className="case-head">
              <span className={`chip ${verdictClass(selected.result.verdict)}`}>{selected.result.verdict}</span>
              <code className="case-id">{selected.id}</code>
              <span className="case-title">{selected.trap}</span>
              <span className="case-meta">score {selected.score} · {formatMs(selected.result.latencyMs)} · {selected.speaker}</span>
            </div>
            {selected.triage && (
              <div className="triage-row">
                <span className="badge">Prism triage</span>
                <span className={`chip ${selected.triage.severity >= 3 ? "red" : selected.triage.severity >= 2 ? "amber" : "green"}`}>
                  {selected.triage.severityLabel}
                </span>
                <span className="badge">{selected.triage.category}</span>
              </div>
            )}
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
              <button type="button" className="btn ghost" onClick={() => setDrawerOpen(true)}>
                Open detail drawer
              </button>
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
                    <div className="pk-list">
                      {immunized.rule && (() => {
                        const ruleId = immunized.rule!.id;
                        const enabled = !disabledRuleIds[ruleId];
                        return (
                          <PreRequestCheckCard
                            key={`${immunized.nodeId}:auto:${ruleId}`}
                            rule={immunized.rule}
                            enabled={enabled}
                            onToggle={() => setDisabledRuleIds((prev) => ({ ...prev, [ruleId]: enabled }))}
                            latencyMs={immunized.elapsedMs}
                            fallback="baseline shield"
                            tier="PRO"
                          />
                        );
                      })()}
                      {immunized.applied.map((a, i) => {
                        const ruleId = a.ruleId;
                        const enabled = !disabledRuleIds[ruleId];
                        const fullRule = rules.find((r) => r.id === ruleId) ?? a;
                        const nextFallback =
                          i + 1 < immunized.applied.length
                            ? immunized.applied[i + 1].ruleId
                            : "Sarvam's latest TTS model";
                        return (
                          <PreRequestCheckCard
                            key={`${immunized.nodeId}:applied:${ruleId}:${i}`}
                            rule={fullRule}
                            enabled={enabled}
                            onToggle={() => setDisabledRuleIds((prev) => ({ ...prev, [ruleId]: enabled }))}
                            latencyMs={immunized.elapsedMs}
                            fallback={nextFallback}
                            tier="BASIC"
                          />
                        );
                      })}
                    </div>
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
                  {liveApi ? (
                    <button className="btn primary" onClick={immunizeLive} disabled={liveBusy}>
                      {liveBusy ? "Healing…" : "Immunize live"}
                    </button>
                  ) : (
                    <span className="badge">live healing needs the local server</span>
                  )}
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

      <section className="section" id="playground">
        <h2>Shield Playground <span className="count">runs in your browser · no backend</span></h2>
        <div className="playground-pick">
          <label className="playground-label" htmlFor="real-break-select">
            Load a real break from this run <span className="count">{breaks.length} breaks scored ≥ 35</span>
          </label>
          <select
            id="real-break-select"
            value={loadedBreak?.id ?? ""}
            onChange={(e) => {
              const n = breaks.find((b) => b.id === e.target.value);
              if (n) setShieldText(n.text);
            }}
          >
            <option value="">Choose one of the {breaks.length} breaks…</option>
            {breaks.map((n) => {
              const imm = chaos.immunized.find((i) => i.nodeId === n.id);
              return (
                <option key={n.id} value={n.id}>
                  {n.score} · {n.trap} · {n.id}
                  {imm ? ` (proven ${imm.before.score} → ${imm.after.score})` : ""}
                </option>
              );
            })}
          </select>
          {loadedBreak && (
            <p className="meta">
              <strong>{loadedBreak.trap}</strong> <code>{loadedBreak.id}</code> — unshielded score{" "}
              <strong>{loadedBreak.score}</strong> ({loadedBreak.result.verdict}).{" "}
              {loadedImmunized ? (
                <>
                  Proven <strong>{loadedImmunized.before.score} → {loadedImmunized.after.score}</strong> after a fresh TTS +
                  Saaras pass —{" "}
                  {loadedImmunized.rule
                    ? `auto rule ${loadedImmunized.rule.id}`
                    : (loadedImmunized.coveredBy ?? []).join(", ") || "baseline shield"}
                  .
                </>
              ) : (
                <>Not one of the five pre-immunized fixes in this run — see what the shield changes below.</>
              )}{" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setSelectedId(loadedBreak.id);
                  setDrawerOpen(true);
                }}
              >
                Open in the node drawer
              </button>
            </p>
          )}
        </div>
        {disabledList.length > 0 && (
          <div className="triage-row" style={{ marginBottom: 12 }}>
            <span className="chip warn">{disabledList.length} rule(s) disabled</span>
            <span className="meta">{disabledList.join(", ")}</span>
            <button type="button" className="btn ghost btn-xs" onClick={() => setDisabledRuleIds({})}>
              Re-enable all
            </button>
          </div>
        )}
        <div className="example-row">
          {SHIELD_EXAMPLES.map((e) => (
            <button key={e.label} className="btn ghost" onClick={() => setShieldText(e.text)}>
              {e.label}
            </button>
          ))}
        </div>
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

      {multilingual && (
        <section className="section">
          <h2>10 Indian languages <span className="count">Mayura translate → shield → TTS → Saaras</span></h2>
          <p className="muted">
            One trap — <code>&lt;break time="1s"/&gt;{multilingual.source}</code> — translated by Mayura into 10 Indian
            languages, shielded, spoken by Sarvam's latest TTS model, and transcribed back by Saaras.
          </p>
          <div className="lang-grid">
            {multilingual.items.map((it) => (
              <article key={it.language_code} className={`lang-card ${it.ok ? "ok" : "bad"}`}>
                <div className="lang-head">
                  <span className="lang-name">{it.language}</span>
                  <code>{it.language_code}</code>
                  <span className={`chip ${it.ok ? "green" : "red"}`}>{it.ok ? "works" : "failed"}</span>
                </div>
                <p className="lang-text">{it.translated}</p>
                {it.audioFile && <audio controls preload="none" src={resolveAudio(it.audioFile)} />}
                {it.transcript && <p className="lang-transcript">“{it.transcript}”</p>}
              </article>
            ))}
          </div>
        </section>
      )}

      <NodeDrawer
        node={drawerOpen ? selected ?? null : null}
        immunized={immunized}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
