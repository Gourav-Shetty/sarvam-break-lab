import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Logo, LogoMark } from "../components/Logo";
import { audioUrl, loadConsumerExamples, readText, type ConsumerExample } from "../lib/api";
import { detectLanguage, LANGUAGES, MODES, modeById, type ModeId } from "../lib/modes";
import { runShield } from "../lib/shield-client";
import { loadShieldRules } from "../lib/data";
import { plainFixes } from "../../../runner/plain-fixes";

const VoiceOrb = lazy(() => import("../components/VoiceOrb"));

const WAVE_BARS = [30, 55, 40, 70, 85, 60, 45, 75, 90, 65, 50, 80, 95, 70, 55, 85, 60, 40, 75, 90, 65, 50, 80, 70, 45, 60, 85, 50];

const FIX_CARDS = [
  { tag: "Markdown", before: "**URGENT** pay today", after: "URGENT pay today", note: "Bold marks removed" },
  { tag: "Rupees", before: "₹1,50,000/-", after: "one lakh fifty thousand rupees", note: "Read in Indian words" },
  { tag: "SSML", before: '<break time="1s"/>Wait for it.', after: "… Wait for it.", note: "Tag turned into a pause" },
  { tag: "Links", before: "Pay at https://bank.example/pay", after: "Pay at", note: "Link removed" },
  { tag: "Emoji", before: "Great job 🎉🔥", after: "Great job", note: "Emoji removed" },
  { tag: "Hindi tags", before: "<खुश>आप आ गए!</खुश>", after: "<happy>आप आ गए!</happy>", note: "Tag mapped to a real emotion" },
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function canUseWebGL(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}
function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <polygon points="7 4 21 12 7 20 7 4" />
    </svg>
  );
}
function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
function ModeIcon({ id }: { id: ModeId }) {
  const common = { viewBox: "0 0 24 24", width: 24, height: 24, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (id === "everyday") {
    return (
      <svg {...common}>
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <path d="M8 9h8M8 13h5" />
      </svg>
    );
  }
  if (id === "story") {
    return (
      <svg {...common}>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    );
  }
  if (id === "study") {
    return (
      <svg {...common}>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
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
  const [fallback, setFallback] = useState<{ cleaned: string; fixes: string[] } | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [copied, setCopied] = useState(false);
  const [orb3d, setOrb3d] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    loadConsumerExamples().then(setExamples).catch(() => setExamples([]));
    setOrb3d(canUseWebGL());
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (!a || !result) return;
    a.src = result.audio;
    a.currentTime = 0;
    setProgress(0);
    a.play().catch(() => {});
    const t = setTimeout(() => resultRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" }), 80);
    return () => clearTimeout(t);
  }, [result, reduce]);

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

  const pickModeAndScroll = (id: ModeId) => {
    chooseMode(id);
    document.getElementById("demo")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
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
      setError("Paste or type some text first.");
      return;
    }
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
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  };

  const reveal = (delay = 0) => ({
    initial: reduce ? false : { opacity: 0, y: 26 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.2 },
    transition: { duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <div className="cv-app">
      {/* ============ HERO ============ */}
      <section className="cv-hero">
        <div className="cv-hero-glow cv-hero-glow-a" aria-hidden="true" />
        <div className="cv-hero-glow cv-hero-glow-b" aria-hidden="true" />
        <div className="cv-hero-grain" aria-hidden="true" />
        <header className="cv-nav">
          <a className="cv-brand" href="#/" aria-label="ChaosVoice home">
            <Logo light size={38} />
          </a>
          <nav className="cv-nav-links" aria-label="Main">
            <a href="#demo">Try it</a>
            <a href="#fixes">What it fixes</a>
            <a href="#modes">Modes</a>
            <a href="#/chaos">For developers</a>
          </nav>
        </header>

        <div className="cv-hero-inner">
          <div className="cv-hero-copy">
            <motion.p className="cv-kicker" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <span className="cv-kicker-dot" /> ChaosVoice · Read anything aloud
            </motion.p>
            <motion.h1 initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}>
              Paste it.
              <br />
              <span className="cv-grad">Hear it right.</span>
            </motion.h1>
            <motion.p className="cv-hero-sub" initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>
              Any text — a bill, a WhatsApp forward, a medicine strip, a story — read aloud properly, in your language.
              We clean the text before the voice speaks.
            </motion.p>
            <motion.div className="cv-hero-cta" initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.25 }}>
              <a className="cv-cta cv-cta-primary" href="#demo">
                Try it now <ArrowIcon />
              </a>
              <a className="cv-cta cv-cta-ghost" href="#/method">
                How we tested it
              </a>
            </motion.div>
            <motion.div className="cv-hero-stats" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.4 }}>
              <span><strong>54</strong> traps tested</span>
              <span><strong>25</strong> ways it breaks</span>
              <span><strong>11</strong> languages</span>
              <span><strong>&lt;1 ms</strong> to clean</span>
            </motion.div>
          </div>

          <div className="cv-stage" aria-hidden="true">
            <div className="cv-orb-wrap">
              {orb3d ? (
                <Suspense fallback={<div className="cv-orb-fallback" />}>
                  <VoiceOrb speaking={speaking} />
                </Suspense>
              ) : (
                <div className="cv-orb-fallback" />
              )}
            </div>
            <div className="cv-ring cv-ring-1" />
            <div className="cv-ring cv-ring-2" />
            <div className="cv-phone">
              <div className="cv-phone-notch" />
              <div className="cv-phone-screen">
                <div className="cv-phone-top">
                  <LogoMark size={22} />
                  <span>ChaosVoice</span>
                </div>
                <p className="cv-phone-label">Read aloud</p>
                <div className="cv-phone-wave">
                  {WAVE_BARS.slice(0, 18).map((h, i) => (
                    <span key={i} style={{ height: `${h}%`, animationDelay: `${i * 0.05}s` }} />
                  ))}
                </div>
                <div className="cv-phone-fixes">
                  <p>We fixed 3 things</p>
                  <span><CheckIcon /> Removed **bold** marks</span>
                  <span><CheckIcon /> Read ₹1,50,000 in Indian words</span>
                  <span><CheckIcon /> Removed a link and emoji</span>
                </div>
                <div className="cv-phone-btn"><PlayIcon /> Play again</div>
              </div>
            </div>
            <div className="cv-float cv-float-a">₹1,50,000 → one lakh fifty thousand rupees</div>
            <div className="cv-float cv-float-b">**bold** → bold</div>
            <div className="cv-float cv-float-c">&lt;break/&gt; → a pause</div>
          </div>
        </div>
        <div className="cv-hero-marquee" aria-hidden="true">
          <div className="cv-marquee-track">
            {[...Array(2)].map((_, k) => (
              <span key={k}>
                हिंदी · English · বাংলা · தமிழ் · తెలుగు · ગુજરાતી · ಕನ್ನಡ · മലയാളം · मराठी · ਪੰਜਾਬੀ · ଓଡ଼ିଆ · हिंदी · English · বাংলা · தமிழ் · తెలుగు · ગુજરાતી · ಕನ್ನಡ · മലയാളം · मराठी · ਪੰਜਾਬੀ · ଓଡ଼ିଆ ·{" "}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ============ DEMO ============ */}
      <section className="cv-section cv-demo" id="demo">
        <div className="cv-wrap">
          <motion.div className="cv-sec-head" {...reveal()}>
            <div>
              <p className="cv-sec-num">01</p>
              <h2>Hear it before you decide</h2>
            </div>
            <p className="cv-sec-copy">
              Paste anything. Pick a language. Tap Listen. We clean the text, speak it with Sarvam's latest TTS model, and
              tell you in plain words what we fixed.
            </p>
          </motion.div>

          <motion.div className="cv-demo-card" {...reveal(0.05)}>
            <div className="cv-mode-row">
              <span className="cv-mode-q">What will you use ChaosVoice for?</span>
              <div className="cv-mode-chips" role="group" aria-label="Mode">
                {MODES.map((m) => (
                  <button key={m.id} type="button" className={`cv-mode-chip ${mode === m.id ? "is-active" : ""}`} aria-pressed={mode === m.id} onClick={() => chooseMode(m.id)}>
                    <ModeIcon id={m.id} /> {m.title}
                  </button>
                ))}
              </div>
            </div>

            <label className="cv-label" htmlFor="cv-text">Your text</label>
            <textarea
              id="cv-text"
              className="cv-textarea"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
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
            <div className="cv-langs" role="group" aria-label="Language">
              {LANGUAGES.map((l) => (
                <button key={l.code} type="button" className={`cv-lang ${language === l.code ? "is-active" : ""}`} aria-pressed={language === l.code} onClick={() => setLanguage(l.code)}>
                  {l.native}
                </button>
              ))}
            </div>
            <div className="cv-actions">
              <motion.button type="button" className="cv-listen" onClick={onListen} disabled={phase === "loading"} whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }}>
                {phase === "loading" ? <span className="cv-spinner" aria-hidden="true" /> : <SpeakerIcon />}
                {phase === "loading" ? "Cleaning your text…" : "Listen"}
              </motion.button>
              <span className="cv-hint">Up to 1,200 characters · 11 languages</span>
            </div>
            {error && <p className="cv-error" role="alert">{error}</p>}
            {modeExamples.length > 0 && (
              <div className="cv-examples">
                <span className="cv-examples-label">Try one:</span>
                {modeExamples.map((ex) => (
                  <button key={ex.id} type="button" className="cv-example" onClick={() => pickExample(ex)}>
                    {ex.title}
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          <AnimatePresence>
            {result && (
              <motion.div
                ref={resultRef}
                className="cv-result"
                initial={reduce ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
              >
                <div className="cv-result-head">
                  <div>
                    <p className="cv-eyebrow">Read aloud</p>
                    <h3>{result.source === "example" ? "Here's how it sounds" : "Your text is ready"}</h3>
                  </div>
                  <span className="cv-result-badge">{result.source === "example" ? "Curated example" : "Live voice"}</span>
                </div>
                <div className="cv-player">
                  <button type="button" className="cv-play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
                    {playing ? <PauseIcon /> : <PlayIcon />}
                  </button>
                  <div className="cv-wave" aria-hidden="true">
                    {WAVE_BARS.map((h, i) => (
                      <span key={i} className={`cv-bar ${speaking ? "is-live" : ""}`} style={{ height: `${h}%`, animationDelay: `${i * 0.045}s` }} />
                    ))}
                  </div>
                  <span className="cv-time">{fmtTime(progress)} / {fmtTime(duration)}</span>
                </div>
                <audio
                  ref={audioRef}
                  onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                  onPlay={() => { setPlaying(true); setSpeaking(true); }}
                  onPause={() => { setPlaying(false); setSpeaking(false); }}
                  onEnded={() => { setPlaying(false); setSpeaking(false); setProgress(0); }}
                />
                <div className="cv-fixes">
                  <h4>{result.fixes.length > 0 ? `We fixed ${result.fixes.length} thing${result.fixes.length === 1 ? "" : "s"}` : "Your text was already clean"}</h4>
                  {result.fixes.length > 0 && (
                    <ul>
                      {result.fixes.map((f, i) => (
                        <motion.li key={f} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.07 * i, duration: 0.25 }}>
                          <CheckIcon /> <span>{f}</span>
                        </motion.li>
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
                  <button type="button" className="cv-btn" onClick={copyClean}>{copied ? "Copied!" : "Copy clean text"}</button>
                  <button
                    type="button"
                    className="cv-btn cv-btn-ghost"
                    onClick={() => {
                      setResult(null);
                      setPhase("idle");
                      setText("");
                      setError(null);
                      setFallback(null);
                    }}
                  >
                    Try another
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {fallback && !result && (
            <section className="cv-result">
              <p className="cv-eyebrow">Cleaned on your device</p>
              <h3>The live voice is busy right now</h3>
              <p className="cv-sec-copy">We still cleaned your text here in your browser. You can hear it with your device voice, or try again in a moment.</p>
              <div className="cv-fixes">
                <h4>{fallback.fixes.length > 0 ? `We fixed ${fallback.fixes.length} thing${fallback.fixes.length === 1 ? "" : "s"}` : "Your text was already clean"}</h4>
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
            </section>
          )}
        </div>
      </section>

      {/* ============ WHAT IT FIXES ============ */}
      <section className="cv-section cv-fixes-sec" id="fixes">
        <div className="cv-wrap">
          <motion.div className="cv-sec-head" {...reveal()}>
            <div>
              <p className="cv-sec-num">02</p>
              <h2>What it fixes</h2>
            </div>
            <p className="cv-sec-copy">
              Voice models read text literally. Bold marks, links, emoji, rupee amounts and markup come out as
              "asterisk asterisk" or "less than break time". ChaosVoice cleans them before the voice speaks.
            </p>
          </motion.div>
          <div className="cv-fix-grid">
            {FIX_CARDS.map((f, i) => (
              <motion.article key={f.tag} className="cv-fix-card" {...reveal(0.04 * i)}>
                <span className="cv-fix-tag">{f.tag}</span>
                <p className="cv-fix-before">{f.before}</p>
                <p className="cv-fix-after">{f.after}</p>
                <p className="cv-fix-note"><CheckIcon /> {f.note}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* ============ MODES ============ */}
      <section className="cv-section cv-modes-sec" id="modes">
        <div className="cv-wrap">
          <motion.div className="cv-sec-head" {...reveal()}>
            <div>
              <p className="cv-sec-num">03</p>
              <h2>Pick your mode</h2>
            </div>
            <p className="cv-sec-copy">One app, four ways to use it. Pick one and the examples and voice follow.</p>
          </motion.div>
          <div className="cv-mode-grid">
            {MODES.map((m, i) => (
              <motion.button key={m.id} type="button" className={`cv-mode-card ${mode === m.id ? "is-active" : ""}`} onClick={() => pickModeAndScroll(m.id)} {...reveal(0.05 * i)} whileTap={{ scale: 0.98 }}>
                <span className="cv-mode-icon"><ModeIcon id={m.id} /></span>
                <span className="cv-mode-title">{m.title}</span>
                <span className="cv-mode-blurb">{m.blurb}</span>
                <span className="cv-mode-go">Use this mode <ArrowIcon /></span>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* ============ LANGUAGES ============ */}
      <section className="cv-section cv-langs-sec">
        <div className="cv-wrap">
          <motion.div className="cv-sec-head" {...reveal()}>
            <div>
              <p className="cv-sec-num">04</p>
              <h2>Eleven languages. One tap.</h2>
            </div>
            <p className="cv-sec-copy">English and ten Indian languages, each with its own voice. Pick the language you think in.</p>
          </motion.div>
          <div className="cv-lang-wall">
            {LANGUAGES.map((l, i) => (
              <motion.button key={l.code} type="button" className={`cv-lang-big ${language === l.code ? "is-active" : ""}`} onClick={() => { setLanguage(l.code); document.getElementById("demo")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); }} {...reveal(0.03 * i)}>
                <span>{l.native}</span>
                <small>{l.label}</small>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* ============ PROOF ============ */}
      <section className="cv-section cv-proof">
        <div className="cv-wrap">
          <motion.div className="cv-sec-head cv-sec-head-dark" {...reveal()}>
            <div>
              <p className="cv-sec-num">05</p>
              <h2>Why it sounds right</h2>
            </div>
            <p className="cv-sec-copy">
              We tested 54 tricky texts on Sarvam's latest TTS model, found 25 ways it breaks, and built a cleaner that
              fixes them before the voice speaks — in under a millisecond.
            </p>
          </motion.div>
          <div className="cv-proof-grid">
            {[
              { n: "54", l: "traps tested", d: "Attack Tree nodes across 4 generations" },
              { n: "25", l: "ways it breaks", d: "breaks scored 35+ on a 0–100 scale" },
              { n: "67", l: "Break Board cases", d: "54 pass · 6 warn · 7 fail" },
              { n: "10/10", l: "Indian languages", d: "translated, shielded, spoken, transcribed back" },
              { n: "11", l: "Sarvam products", d: "one trap through the whole stack" },
              { n: "<1 ms", l: "to clean", d: "deterministic shield, no LLM in the hot path" },
            ].map((s, i) => (
              <motion.div key={s.l} className="cv-proof-card" {...reveal(0.04 * i)}>
                <span className="cv-proof-num">{s.n}</span>
                <span className="cv-proof-label">{s.l}</span>
                <span className="cv-proof-desc">{s.d}</span>
              </motion.div>
            ))}
          </div>
          <div className="cv-proof-links">
            <a href="#/chaos">Attack Tree <ArrowIcon /></a>
            <a href="#/board">Break Board <ArrowIcon /></a>
            <a href="#/ecosystem">Ecosystem pass <ArrowIcon /></a>
            <a href="#/method">Method <ArrowIcon /></a>
          </div>
        </div>
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="cv-footer">
        <div className="cv-wrap cv-footer-inner">
          <div>
            <Logo light size={34} />
            <p className="cv-footer-tag">Paste it. Hear it right.</p>
          </div>
          <div className="cv-footer-links">
            <a href="#demo">Try it</a>
            <a href="#fixes">What it fixes</a>
            <a href="#modes">Modes</a>
            <a href="#/chaos">For developers</a>
            <a href="#/method">How we tested it</a>
            <a href="https://github.com/Gourav-Shetty/sarvam-break-lab" target="_blank" rel="noreferrer">GitHub ↗</a>
          </div>
          <p className="cv-footer-credit">ChaosVoice · Sarvam Year-End Hackathon 2026 · Beta Testers track</p>
        </div>
      </footer>
    </div>
  );
}
