import { useEffect, useMemo, useRef, useState } from "react";
import { Logo } from "../components/Logo";
import { audioUrl, loadConsumerExamples, readText, type ConsumerExample } from "../lib/api";
import { detectLanguage, LANGUAGES, MODES, modeById, type ModeId } from "../lib/modes";
import { runShield } from "../lib/shield-client";
import { loadShieldRules } from "../lib/data";
import { plainFixes } from "../../../runner/plain-fixes";

const WAVE_BARS = [30, 55, 40, 70, 85, 60, 45, 75, 90, 65, 50, 80, 95, 70, 55, 85, 60, 40, 75, 90, 65, 50, 80, 70, 45, 60, 85, 50];

const FIX_ROWS = [
  { tag: "Markdown", before: "**URGENT** pay today", after: "URGENT pay today", note: "Bold marks removed" },
  { tag: "Rupees", before: "₹1,50,000/-", after: "one lakh fifty thousand rupees", note: "Read in Indian words" },
  { tag: "SSML", before: '<break time="1s"/>Wait for it.', after: "… Wait for it.", note: "Tag turned into a pause" },
  { tag: "Links", before: "Pay at https://bank.example/pay", after: "Pay at", note: "Link removed" },
  { tag: "Emoji", before: "Great job 🎉🔥", after: "Great job", note: "Emoji removed" },
  { tag: "Hindi tags", before: "<खुश>आप आ गए!</खुश>", after: "<happy>आप आ गए!</happy>", note: "Tag mapped to a real emotion" },
];

const TEST_ROWS = [
  { label: "Languages", value: "10 of 10 Indian languages work end-to-end" },
  { label: "Break Board", value: "54 pass, 6 warn, 7 fail of 67 cases" },
  { label: "Traps tested", value: "54 traps, 25 breaks, max score 70" },
  { label: "Clean time", value: "Under 1 ms, deterministic, no LLM in the hot path" },
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <polygon points="7 4 21 12 7 20 7 4" />
    </svg>
  );
}
function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

interface ResultState {
  audio: string;
  cleaned: string;
  fixes: string[];
  shieldMs: number;
  chunks: number;
  cached?: boolean;
  source: "example" | "live";
}

export function Home() {
  const [mode, setMode] = useState<ModeId>(() => {
    try {
      return modeById(localStorage.getItem("cv-mode"))?.id ?? "everyday";
    } catch {
      return "everyday";
    }
  });
  const [examples, setExamples] = useState<ConsumerExample[]>([]);
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<string>(() => detectLanguage());
  const [phase, setPhase] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [result, setResult] = useState<ResultState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fallback, setFallback] = useState<{ cleaned: string; fixes: string[] } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [copied, setCopied] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    loadConsumerExamples().then(setExamples).catch(() => setExamples([]));
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (!a || !result) return;
    a.src = result.audio;
    a.currentTime = 0;
    setProgress(0);
    a.play().catch(() => {});
  }, [result]);

  const modeDef = modeById(mode);
  const modeExamples = useMemo(() => {
    if (!modeDef) return [];
    return modeDef.exampleIds.map((id) => examples.find((e) => e.id === id)).filter((e): e is ConsumerExample => Boolean(e));
  }, [modeDef, examples]);

  const chooseMode = (id: ModeId) => {
    setMode(id);
    try {
      localStorage.setItem("cv-mode", id);
    } catch {
      /* ignore */
    }
  };

  const pickExample = (ex: ConsumerExample) => {
    setText(ex.text);
    setLanguage(ex.language);
    setError(null);
    setFallback(null);
    setResult({ audio: audioUrl(ex.audioFile), cleaned: ex.cleaned, fixes: ex.fixes, shieldMs: ex.shieldMs, chunks: ex.chunks, source: "example" });
    setPhase("done");
  };

  const onListen = async () => {
    const t = text.trim();
    if (!t) {
      setFormError("Paste or type some text first.");
      return;
    }
    setFormError(null);
    setError(null);
    setFallback(null);
    setCopied(false);
    const ex = examples.find((e) => e.text === t && e.language === language) ?? examples.find((e) => e.text === t);
    if (ex) {
      setResult({ audio: audioUrl(ex.audioFile), cleaned: ex.cleaned, fixes: ex.fixes, shieldMs: ex.shieldMs, chunks: ex.chunks, source: "example" });
      setPhase("done");
      return;
    }
    setPhase("loading");
    setResult(null);
    try {
      const r = await readText({ text: t, language, mode });
      setResult({ audio: r.audio, cleaned: r.cleaned, fixes: r.fixes, shieldMs: r.shieldMs, chunks: r.chunks, cached: r.cached, source: "live" });
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setPhase("error");
      try {
        const rules = await loadShieldRules();
        const sh = runShield(t, rules);
        setFallback({ cleaned: sh.text, fixes: plainFixes(sh.applied) });
      } catch {
        /* ignore */
      }
    }
  };

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  };

  const copyClean = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.cleaned);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const speakWithDevice = () => {
    if (!fallback || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(fallback.cleaned);
    u.lang = language;
    window.speechSynthesis.speak(u);
  };

  const reset = () => {
    setResult(null);
    setPhase("idle");
    setText("");
    setError(null);
    setFallback(null);
  };

  return (
    <div className="cv-app">
      <header className="cv-top">
        <a className="cv-brand" href="#/" aria-label="ChaosVoice home">
          <Logo size={32} />
        </a>
        <nav className="cv-top-links" aria-label="Main">
          <a href="#/chaos">For developers</a>
          <a href="#/method">How we tested it</a>
        </nav>
      </header>

      <main className="cv-main">
        <div className="cv-head">
          <h1>Read text aloud</h1>
          <p className="cv-lede">
            Paste text and hear it read properly in 11 languages. We clean markup, links, emoji and rupee amounts before
            the voice speaks.
          </p>
        </div>

        <section className="cv-card cv-form" aria-labelledby="cv-form-title">
          <h2 id="cv-form-title" className="cv-card-title">Your text</h2>
          <label className="cv-label" htmlFor="cv-text">Text to read</label>
          <textarea
            id="cv-text"
            className="cv-textarea"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (formError) setFormError(null);
              if (phase === "error") {
                setPhase("idle");
                setError(null);
              }
            }}
            placeholder={modeDef?.placeholder}
            rows={4}
            maxLength={1200}
            spellCheck={false}
          />
          <div className="cv-row">
            <div className="cv-field">
              <label className="cv-label" htmlFor="cv-language">Language</label>
              <select id="cv-language" className="cv-select" value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.native === l.label ? l.label : `${l.native} — ${l.label}`}</option>
                ))}
              </select>
            </div>
            <div className="cv-field">
              <label className="cv-label" htmlFor="cv-mode">Mode</label>
              <select id="cv-mode" className="cv-select" value={mode} onChange={(e) => chooseMode(e.target.value as ModeId)}>
                {MODES.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="cv-actions">
            <button type="button" className="cv-btn cv-btn-primary" onClick={onListen} disabled={phase === "loading"}>
              {phase === "loading" ? "Cleaning…" : "Listen"}
            </button>
            <span className="cv-hint">Up to 1,200 characters</span>
          </div>
          {formError && <p className="cv-error" role="alert">{formError}</p>}
          {modeExamples.length > 0 && (
            <div className="cv-examples">
              <span className="cv-examples-label">Examples</span>
              {modeExamples.map((ex) => (
                <button key={ex.id} type="button" className="cv-example" onClick={() => pickExample(ex)}>
                  {ex.title}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="cv-card cv-result-slot" aria-live="polite" aria-busy={phase === "loading"}>
          {phase === "loading" && (
            <div className="cv-state">
              <span className="cv-spinner" aria-hidden="true" />
              <p>Cleaning your text…</p>
            </div>
          )}

          {phase === "idle" && !result && !fallback && (
            <div className="cv-state">
              <p className="cv-muted">Your audio will appear here.</p>
            </div>
          )}

          {result && (
            <div className="cv-result">
              <div className="cv-result-head">
                <h2 className="cv-card-title">{result.source === "example" ? "Example audio" : "Your audio"}</h2>
                <span className="cv-result-badge">{result.source === "example" ? "Example" : "Live voice"}</span>
              </div>
              <div className="cv-player">
                <button type="button" className="cv-play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </button>
                <div className="cv-wave" aria-hidden="true">
                  {WAVE_BARS.map((h, i) => (
                    <span key={i} className={`cv-bar ${playing ? "is-live" : ""}`} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <span className="cv-time">{fmtTime(progress)} / {fmtTime(duration)}</span>
              </div>
              <audio
                ref={audioRef}
                onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => { setPlaying(false); setProgress(0); }}
              />
              <div className="cv-fixes">
                <h3>{result.fixes.length > 0 ? `Fixed ${result.fixes.length} thing${result.fixes.length === 1 ? "" : "s"}` : "Your text was already clean"}</h3>
                {result.fixes.length > 0 && (
                  <ul>
                    {result.fixes.map((f) => (
                      <li key={f}><CheckIcon /> <span>{f}</span></li>
                    ))}
                  </ul>
                )}
                <p className="cv-meta">
                  Cleaned in {result.shieldMs.toFixed(2)} ms · {result.chunks} part{result.chunks === 1 ? "" : "s"}
                  {result.cached ? " · instant replay" : ""}
                </p>
              </div>
              <div className="cv-result-actions">
                <button type="button" className="cv-btn cv-btn-primary" onClick={togglePlay}>{playing ? "Pause" : "Play again"}</button>
                <button type="button" className="cv-btn" onClick={copyClean}>{copied ? "Copied" : "Copy clean text"}</button>
                <button type="button" className="cv-btn cv-btn-ghost" onClick={reset}>Try another</button>
              </div>
            </div>
          )}

          {fallback && !result && phase === "error" && (
            <div className="cv-result">
              <div className="cv-result-head">
                <h2 className="cv-card-title">The live voice is busy right now</h2>
                <span className="cv-result-badge cv-result-badge-error">Error</span>
              </div>
              {error && <p className="cv-error" role="alert">{error}</p>}
              <p className="cv-muted">We still cleaned your text here in your browser. Hear it with your device voice, or try again in a moment.</p>
              <div className="cv-fixes">
                <h3>{fallback.fixes.length > 0 ? `Fixed ${fallback.fixes.length} thing${fallback.fixes.length === 1 ? "" : "s"}` : "Your text was already clean"}</h3>
                {fallback.fixes.length > 0 && (
                  <ul>
                    {fallback.fixes.map((f) => (
                      <li key={f}><CheckIcon /> <span>{f}</span></li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="cv-result-actions">
                <button type="button" className="cv-btn cv-btn-primary" onClick={speakWithDevice}>Hear with device voice</button>
                <button type="button" className="cv-btn" onClick={onListen}>Try again</button>
              </div>
            </div>
          )}

          {phase === "error" && !fallback && (
            <div className="cv-state">
              <p className="cv-error" role="alert">{error ?? "Something went wrong. Please try again."}</p>
              <button type="button" className="cv-btn cv-btn-primary" onClick={onListen}>Try again</button>
            </div>
          )}
        </section>

        <section className="cv-section" aria-labelledby="cv-fixes-title">
          <h2 id="cv-fixes-title">What gets cleaned</h2>
          <div className="cv-table-wrap">
            <table className="cv-table">
              <thead>
                <tr><th>Before</th><th>After</th><th>Fix</th></tr>
              </thead>
              <tbody>
                {FIX_ROWS.map((f) => (
                  <tr key={f.tag}>
                    <td data-label="Before"><code>{f.before}</code></td>
                    <td data-label="After">{f.after}</td>
                    <td data-label="Fix">{f.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="cv-section" aria-labelledby="cv-tests-title">
          <h2 id="cv-tests-title">Test results</h2>
          <div className="cv-table-wrap">
            <table className="cv-table cv-table-compact">
              <tbody>
                {TEST_ROWS.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td>{r.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cv-links">
            <a href="#/method">How we tested it</a> · <a href="#/chaos">Attack Tree</a> · <a href="#/board">Break Board</a> ·{" "}
            <a href="#/ecosystem">Ecosystem pass</a>
          </p>
        </section>
      </main>

      <footer className="cv-footer">
        <span>ChaosVoice · Sarvam Year-End Hackathon 2026 · Beta Testers track</span>
        <span>
          <a href="#/chaos">For developers</a> ·{" "}
          <a href="https://github.com/Gourav-Shetty/sarvam-break-lab" target="_blank" rel="noreferrer">GitHub</a>
        </span>
      </footer>
    </div>
  );
}
