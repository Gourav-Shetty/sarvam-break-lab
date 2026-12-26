import { useEffect, useState } from "react";
import type { CoworkPublic, CriticPublic, DictatePublic, DubbingPublic, PdfPreflightPublic, VoiceAgentPublic } from "../lib/data";
import { audioUrl, loadCowork, loadCritic, loadDictate, loadDubbing, loadPdfPreflight, loadVoiceAgent } from "../lib/data";
import { formatDate, formatMs } from "../lib/format";

const PRODUCTS = [
  "Sarvam's latest TTS model",
  "Saaras",
  "Sarvam 105B",
  "Sarvam Prism",
  "Mayura",
  "Document AI",
  "Dictate",
  "Content Studio",
  "Token Factory",
  "Voice Agents (Samvaad)",
  "Cowork",
];

function verdictTone(v: string): string {
  if (v === "ship") return "pass";
  if (v === "ship-with-caveats" || v === "revise") return "warn";
  return "fail";
}

function verdictLabel(v: string): string {
  if (v === "ship-with-caveats") return "ship with caveats";
  return v;
}

export function Ecosystem() {
  const [pdf, setPdf] = useState<PdfPreflightPublic | null | undefined>(undefined);
  const [dictate, setDictate] = useState<DictatePublic | null | undefined>(undefined);
  const [critic, setCritic] = useState<CriticPublic | null | undefined>(undefined);
  const [dubbing, setDubbing] = useState<DubbingPublic | null | undefined>(undefined);
  const [voiceAgent, setVoiceAgent] = useState<VoiceAgentPublic | null | undefined>(undefined);
  const [cowork, setCowork] = useState<CoworkPublic | null | undefined>(undefined);

  useEffect(() => {
    loadPdfPreflight().then(setPdf).catch(() => setPdf(null));
    loadDictate().then(setDictate).catch(() => setDictate(null));
    loadCritic().then(setCritic).catch(() => setCritic(null));
    loadDubbing().then(setDubbing).catch(() => setDubbing(null));
    loadVoiceAgent().then(setVoiceAgent).catch(() => setVoiceAgent(null));
    loadCowork().then(setCowork).catch(() => setCowork(null));
  }, []);

  if (
    pdf === undefined &&
    dictate === undefined &&
    critic === undefined &&
    dubbing === undefined &&
    voiceAgent === undefined &&
    cowork === undefined
  ) {
    return (
      <section className="panel">
        <p className="muted">Loading the ecosystem pass…</p>
      </section>
    );
  }

  return (
    <div className="ecosystem">
      <section className="hero">
        <p className="eyebrow">Sarvam Ecosystem Pass</p>
        <h1>One trap, every product.</h1>
        <p className="lede">
          ChaosVoice doesn't stop at TTS. The same trap travels through Mayura, Document AI, Dictate, Content Studio,
          Token Factory, Voice Agents and Cowork — each product doing the job it was built for. Every number below is from
          a real run.
        </p>
        <div className="eco-products">
          {PRODUCTS.map((p) => (
            <span key={p} className="badge">{p}</span>
          ))}
        </div>
      </section>

      {pdf && (
        <section className="section">
          <h2>Document AI preflight <span className="count">parse → shield → speak</span></h2>
          <p className="lede">
            A narration brief goes through Document AI Parse, which returns its text blocks — tables as HTML. The shield
            strips the markup, reads rupees in lakhs, removes the URL and emoji, and chunks the page under 500 characters
            before a single character reaches TTS.
          </p>
          <div className="stats">
            <div className="stat"><span className="stat-num">{pdf.source.pages}</span><span className="stat-label">page parsed</span></div>
            <div className="stat"><span className="stat-num">{pdf.source.blocks}</span><span className="stat-label">text blocks</span></div>
            <div className="stat warn"><span className="stat-num">{pdf.preflight.hazards.length}</span><span className="stat-label">hazard types</span></div>
            <div className="stat pass"><span className="stat-num">{pdf.preflight.chunks.length}</span><span className="stat-label">safe chunks</span></div>
          </div>

          <div className="eco-hazards">
            {pdf.preflight.hazards.map((h) => (
              <div key={h.rule} className="eco-hazard">
                <div className="eco-hazard-head">
                  <code>{h.rule}</code>
                  <span className="chip warn">×{h.count}</span>
                </div>
                <p>{h.label}</p>
                <p className="eco-examples">{h.examples.join("  ·  ")}</p>
              </div>
            ))}
          </div>

          <div className="dual-wave">
            <div className="wave-card bad">
              <div className="wave-title">Before <span>{pdf.audio.before.durationSec ? `${pdf.audio.before.durationSec.toFixed(1)}s` : "raw"}</span></div>
              <p className="eco-excerpt">{pdf.audio.before.text}</p>
              {pdf.audio.before.audioFile && <audio controls preload="none" src={audioUrl(pdf.audio.before.audioFile)} />}
              {pdf.audio.before.transcript && <p className="eco-transcript">Saaras: “{pdf.audio.before.transcript}”</p>}
            </div>
            <div className="wave-card good">
              <div className="wave-title">After <span>{pdf.audio.after.durationSec ? `${pdf.audio.after.durationSec.toFixed(1)}s` : "shielded"}</span></div>
              <p className="eco-excerpt">{pdf.audio.after.text}</p>
              {pdf.audio.after.audioFile && <audio controls preload="none" src={audioUrl(pdf.audio.after.audioFile)} />}
              {pdf.audio.after.transcript && <p className="eco-transcript">Saaras: “{pdf.audio.after.transcript}”</p>}
            </div>
          </div>

          <div className="eco-text-grid">
            <div>
              <p className="label">Raw parse · {pdf.preflight.stats.rawChars} chars</p>
              <pre className="eco-pre">{pdf.preflight.raw}</pre>
            </div>
            <div>
              <p className="label">Shielded · {pdf.preflight.stats.shieldedChars} chars · {pdf.preflight.chunks.length} chunks</p>
              <pre className="eco-pre">{pdf.preflight.shielded}</pre>
            </div>
          </div>
          <ul className="applied-list">
            {pdf.preflight.applied.map((a, i) => (
              <li key={i}><code>{a.ruleId}</code> {a.description}</li>
            ))}
          </ul>
        </section>
      )}

      {dictate && (
        <section className="section">
          <h2>Dictate differential <span className="count">Saaras hears · Dictate finishes</span></h2>
          <p className="lede">
            Saaras writes what it heard; Dictate writes what the person meant. The same five clips from the Break Board,
            through both products.
          </p>
          <div className="eco-dictate-grid">
            {dictate.items.map((it) => (
              <article key={it.id} className={`eco-dictate ${it.ok ? "" : "bad"}`}>
                <div className="eco-dictate-head">
                  <span className="eco-dictate-title">{it.title}</span>
                  <code>{it.language_code}</code>
                  {it.change && <span className="chip warn">{it.change}</span>}
                </div>
                {it.audioFile && <audio controls preload="none" src={audioUrl(it.audioFile)} />}
                <div className="eco-dictate-cols">
                  <div>
                    <p className="label">Saaras · raw</p>
                    <p className="eco-dictate-text">{it.saaras}</p>
                  </div>
                  <div>
                    <p className="label">Dictate · finished</p>
                    <p className="eco-dictate-text">{it.dictateText}</p>
                  </div>
                </div>
                {it.note && <p className="eco-note">{it.note}</p>}
                <p className="meta">{formatMs(it.latencyMs)} · {it.ok ? "both ok" : it.error ?? "failed"}</p>
              </article>
            ))}
          </div>
          <p className="muted eco-footnote">
            Want to try your own voice? The <a href="#/lab">local Lab</a> has a mic recorder that sends a clip to Saaras and
            Dictate side by side (needs <code>npm run dev</code>).
          </p>
        </section>
      )}

      {dubbing && (
        <section className="section">
          <h2>Content Studio dubbing <span className="count">one job → {dubbing.languages.length} languages</span></h2>
          <p className="lede">
            The {dubbing.source.durationSec.toFixed(0)}-second intro of the demo film, dubbed by the Content Studio Dubbing
            API — one job, voice cloning on, audio and SRT back for every language.
          </p>
          <div className="eco-dub-source">
            <div>
              <p className="label">Source · English</p>
              <p className="eco-dictate-text">{dubbing.source.transcript}</p>
            </div>
            {dubbing.source.audioFile && <audio controls preload="none" src={audioUrl(dubbing.source.audioFile)} />}
          </div>
          <div className="eco-dub-grid">
            {dubbing.languages.map((l) => (
              <article key={l.language_code} className={`eco-dub ${l.status === "completed" ? "" : "bad"}`}>
                <div className="eco-dictate-head">
                  <span className="eco-dictate-title">{l.language}</span>
                  <code>{l.language_code}</code>
                  <span className={`chip ${l.status === "completed" ? "pass" : "fail"}`}>{l.status}</span>
                </div>
                {l.audioFile && <audio controls preload="none" src={audioUrl(l.audioFile)} />}
                {l.srt && <pre className="eco-pre eco-srt">{l.srt}</pre>}
              </article>
            ))}
          </div>
          <p className="meta">Job finished in {Math.round(dubbing.elapsedMs / 1000)}s · {dubbing.languages.filter((l) => l.audioFile).length}/{dubbing.languages.length} audio tracks returned</p>
        </section>
      )}

      {critic && (
        <section className="section">
          <h2>Token Factory critic <span className="count">a second model reviews the fixes</span></h2>
          <p className="lede">
            The healer (Sarvam 105B) writes the rules. A different Token Factory model reviews them and the run, and returns
            a release-readiness verdict with structured output.
          </p>
          <div className={`eco-critic ${verdictTone(critic.report.verdict)}`}>
            <div className="eco-critic-head">
              <span className={`chip ${verdictTone(critic.report.verdict)}`}>{verdictLabel(critic.report.verdict)}</span>
              <span className="badge">{critic.report.model}</span>
              <span className="meta">{formatMs(critic.report.latencyMs)}</span>
            </div>
            <p className="eco-critic-summary">{critic.report.summary}</p>
            <div className="eco-critic-cols">
              <div>
                <p className="label">Strengths</p>
                <ul className="eco-list">
                  {critic.report.strengths.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div>
                <p className="label">Residual risks</p>
                <ul className="eco-list">
                  {critic.report.risks.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Fix</th><th>Critic verdict</th><th>Reason</th></tr>
              </thead>
              <tbody>
                {critic.report.fixes.map((f) => (
                  <tr key={f.nodeId}>
                    <td><code>{f.nodeId}</code></td>
                    <td><span className={`chip ${verdictTone(f.verdict)}`}>{f.verdict}</span></td>
                    <td>{f.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="meta">
            Run under review: {critic.run.total} nodes · {critic.run.breaks} breaks · max score {critic.run.maxScore} ·{" "}
            {critic.run.generations} generations
            {critic.baseline ? ` · public Flash baseline ${critic.baseline.pass}/${critic.baseline.warn}/${critic.baseline.fail}` : ""}
          </p>
        </section>
      )}

      {voiceAgent && (
        <section className="section">
          <h2>Voice Agents — Preflight Line <span className="count">Samvaad · agent v{voiceAgent.appVersion}</span></h2>
          <p className="lede">
            The tenth product is an agent, not just a model call: <strong>{voiceAgent.agent}</strong> answers a preflight
            hotline. Callers describe text on its way to text-to-speech; the agent names what could break and how the
            shield cleans it. These are simulated callers — the platform's AI judge grades ChaosVoice's own regression
            suite against the committed agent.
          </p>
          <div className="stats">
            <div className={`stat ${voiceAgent.totals.failed === 0 ? "pass" : "warn"}`}>
              <span className="stat-num">{voiceAgent.totals.passed}/{voiceAgent.totals.cases}</span>
              <span className="stat-label">cases passed</span>
            </div>
            <div className="stat pass">
              <span className="stat-num">{voiceAgent.totals.behaviorsPassed}</span>
              <span className="stat-label">behaviours passed</span>
            </div>
            <div className={`stat ${voiceAgent.totals.behaviorsFailed > 0 ? "fail" : ""}`}>
              <span className="stat-num">{voiceAgent.totals.behaviorsFailed}</span>
              <span className="stat-label">behaviours failed</span>
            </div>
            <div className="stat">
              <span className="stat-num">{voiceAgent.totals.behaviorsNotGraded}</span>
              <span className="stat-label">not graded by judge</span>
            </div>
          </div>
          <div className="eco-va-grid">
            {voiceAgent.cases.map((c) => (
              <article key={c.testCaseId} className={`eco-va ${c.passed ? "" : "bad"}`}>
                <div className="eco-dictate-head">
                  <span className="eco-dictate-title">{c.name}</span>
                  <code>{c.category}</code>
                  <span className={`chip ${c.passed ? "pass" : "fail"}`}>{c.passed ? "pass" : "fail"}</span>
                </div>
                <ul className="eco-va-behaviors">
                  {c.behaviors.map((b) => (
                    <li key={b.name} className={b.graded ? (b.passed ? "pass" : "fail") : "ungraded"}>
                      <span className={`chip ${b.graded ? (b.passed ? "pass" : "fail") : "warn"}`}>
                        {b.graded ? (b.passed ? "pass" : "fail") : "not graded"}
                      </span>
                      <div>
                        <strong>{b.name}</strong>
                        {b.graded && b.reasoning && <p>{b.reasoning}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
                {c.transcript.length > 0 && (
                  <details className="eco-va-transcript">
                    <summary>Transcript · {c.transcript.length} turns</summary>
                    {c.scenario && <p className="eco-note"><strong>Simulated caller brief:</strong> {c.scenario}</p>}
                    <div className="eco-va-turns">
                      {c.transcript.map((t, i) => (
                        <p key={i} className={`eco-va-turn ${t.role === "assistant" ? "agent" : "caller"}`}>
                          <span>{t.role === "assistant" ? "Agent" : t.role === "user" ? "Caller" : t.role}</span>
                          {t.text}
                        </p>
                      ))}
                    </div>
                  </details>
                )}
              </article>
            ))}
          </div>
          <p className="meta">
            {voiceAgent.agent} · v{voiceAgent.appVersion} · run <code>{voiceAgent.runId}</code> · {new Date(voiceAgent.runAt).toLocaleString()}
          </p>
          <p className="muted eco-footnote">{voiceAgent.note}</p>
        </section>
      )}

      {cowork && (
        <section className="section">
          <h2>Cowork — Release Readiness <span className="count">Indus Cowork · {cowork.skill}</span></h2>
          <p className="lede">
            The eleventh product is a teammate, not a model call: an <strong>Indus Cowork</strong> skill receives the same
            public evidence pack this site is built from and writes the ship / no-ship brief on its own. Every claim cites
            fact keys from the pack, and ChaosVoice re-checks each citation against the data before publishing. Cowork's
            answer is below verbatim — the verdict, risks and gaps are its judgement on the evidence snapshot.
          </p>
          <div className={`eco-critic ${verdictTone(cowork.verdict)}`}>
            <div className="eco-critic-head">
              <span className={`chip ${verdictTone(cowork.verdict)}`}>{verdictLabel(cowork.verdict)}</span>
              <span className="badge">Cowork · {cowork.agent}</span>
              {cowork.stale && <span className="chip warn">stale evidence snapshot</span>}
              <span className="meta">{formatDate(cowork.runAt)}</span>
            </div>
            <p className="eco-critic-summary">{cowork.headline}</p>
          </div>
          <div className="stats">
            <div className={`stat ${cowork.checks.mismatch === 0 ? "pass" : "fail"}`}>
              <span className="stat-num">{cowork.checks.backed}/{cowork.checks.claims}</span>
              <span className="stat-label">citations backed</span>
            </div>
            <div className={`stat ${cowork.checks.figuresBacked === cowork.checks.figures ? "pass" : "fail"}`}>
              <span className="stat-num">{cowork.checks.figuresBacked}/{cowork.checks.figures}</span>
              <span className="stat-label">claim figures backed</span>
            </div>
            <div className={`stat ${cowork.checks.mismatch === 0 ? "pass" : "fail"}`}>
              <span className="stat-num">{cowork.checks.mismatch}</span>
              <span className="stat-label">citation mismatches</span>
            </div>
            <div className={`stat ${cowork.checks.uncited === 0 ? "pass" : "warn"}`}>
              <span className="stat-num">{cowork.checks.uncited}</span>
              <span className="stat-label">uncited claims</span>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Claim</th><th>Cited facts</th><th>Citation check</th></tr>
              </thead>
              <tbody>
                {cowork.claims.map((c, i) => (
                  <tr key={i}>
                    <td>{c.claim}</td>
                    <td>
                      {c.facts.slice(0, 3).map((f) => (
                        <span key={f}><code>{f}</code>{" "}</span>
                      ))}
                      {c.facts.length > 3 && <span className="meta">+{c.facts.length - 3} more</span>}
                      {c.facts.length === 0 && <span className="meta">none</span>}
                    </td>
                    <td>
                      <span className={`chip ${c.status === "backed" ? "pass" : c.status === "uncited" ? "warn" : "fail"}`}>{c.status}</span>
                      {c.unknownFacts.length > 0 && <p className="meta">unknown key: <code>{c.unknownFacts.join(", ")}</code></p>}
                      {c.unbackedFigures.length > 0 && <p className="meta">unbacked figure: <code>{c.unbackedFigures.join(", ")}</code></p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="eco-critic-cols">
            <div>
              <p className="label">Open risks · Cowork's judgement</p>
              <ul className="eco-list">{cowork.risks.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </div>
            <div>
              <p className="label">Next actions</p>
              <ul className="eco-list">{cowork.nextActions.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </div>
          </div>
          {cowork.gaps.length > 0 && (
            <>
              <p className="label">Gaps in the evidence</p>
              <ul className="eco-list">{cowork.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
            </>
          )}
          <details className="eco-va-transcript">
            <summary>Verbatim Cowork brief</summary>
            <pre className="eco-pre">{cowork.rawBrief}</pre>
          </details>
          <p className="meta">
            {cowork.skill} · {cowork.agent} · run {formatDate(cowork.runAt)} · evidence snapshot <code>{cowork.evidenceSha256.slice(0, 12)}</code>
          </p>
          <p className="muted eco-footnote">{cowork.note}</p>
        </section>
      )}
    </div>
  );
}
