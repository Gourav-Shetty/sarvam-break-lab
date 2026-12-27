import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { ShieldRule } from "../../../runner/shield-core";
import { audioUrl, loadChaos, loadShieldRules, type ChaosPublic } from "../lib/data";
import { buildDiff, heroLedger, selectHeroSpecimens, shieldReadout } from "../lib/hero-data";
import { LANGUAGES } from "../lib/modes";
import { runShield } from "../lib/shield-client";

type HeroView = "raw" | "shielded";

/** Number of timed shield runs per specimen (after one warm-up call). */
const BENCH_RUNS = 25;

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function fmtWer(wer: number | null): string {
  return wer == null ? "n/a" : wer.toFixed(2);
}

function PlayGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 2.2v11.6L13.6 8 4 2.2Z" fill="currentColor" />
    </svg>
  );
}

function PauseGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.2" y="2.4" width="3.4" height="11.2" fill="currentColor" />
      <rect x="9.4" y="2.4" width="3.4" height="11.2" fill="currentColor" />
    </svg>
  );
}

export function HeroEditorial({ reduce }: { reduce: boolean }) {
  const [chaos, setChaos] = useState<ChaosPublic | null | undefined>(undefined);
  const [rules, setRules] = useState<ShieldRule[] | null>(null);
  const [tabIndex, setTabIndex] = useState(0);
  const [view, setView] = useState<HeroView>("raw");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [measured, setMeasured] = useState<Record<string, number>>({});

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playingRef = useRef(false);
  const specimenRef = useRef<HTMLParagraphElement | null>(null);
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});

  // Real run data only. `chaos === undefined` means still loading, `null` means it did not load.
  useEffect(() => {
    let alive = true;
    loadChaos()
      .then((data) => {
        if (alive) setChaos(data);
      })
      .catch(() => {
        if (alive) setChaos(null);
      });
    loadShieldRules()
      .then((list) => {
        if (alive) setRules(list);
      })
      .catch(() => {
        if (alive) setRules([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const specimens = useMemo(() => selectHeroSpecimens(chaos), [chaos]);
  const ledger = useMemo(() => heroLedger(chaos, LANGUAGES.length), [chaos]);

  const idx = specimens.length > 0 ? Math.min(tabIndex, specimens.length - 1) : 0;
  const active = specimens.length > 0 ? specimens[idx] : null;
  const clip = active ? (view === "raw" ? active.before : active.after) : null;
  const src = clip?.audioFile ? audioUrl(clip.audioFile) : "";

  const diff = useMemo(() => (active ? buildDiff(active.raw, active.shielded, active.applied) : null), [active]);

  // An annotation sits above its trap hunk; if the hunk is too close to the right edge, align the label to its right edge instead.
  const measureAnnotations = useCallback(() => {
    const box = specimenRef.current;
    if (!box) return;
    const boxRight = box.getBoundingClientRect().right;
    const next: Record<string, boolean> = {};
    box.querySelectorAll<HTMLElement>(".he-annot[data-idx]").forEach((annot) => {
      const trap = annot.parentElement;
      const key = annot.dataset.idx ?? "";
      if (!trap || !key) return;
      if (trap.getBoundingClientRect().left + annot.offsetWidth > boxRight - 1) next[key] = true;
    });
    setFlipped((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (prevKeys.length === nextKeys.length && nextKeys.every((k) => prev[k] === next[k])) return prev;
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    measureAnnotations();
  }, [measureAnnotations, diff, view, idx]);

  useEffect(() => {
    const box = specimenRef.current;
    if (!box) return;
    let alive = true;
    const remeasure = () => {
      if (alive) measureAnnotations();
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(remeasure) : null;
    ro?.observe(box);
    window.addEventListener("resize", remeasure);
    document.fonts?.ready.then(remeasure).catch(() => undefined);
    return () => {
      alive = false;
      ro?.disconnect();
      window.removeEventListener("resize", remeasure);
    };
  }, [measureAnnotations, diff, view, idx, active]);

  // Measure the real shield on this device: one warm-up then the average of BENCH_RUNS timed runs.
  useEffect(() => {
    if (!rules || specimens.length === 0) return;
    const out: Record<string, number> = {};
    for (const s of specimens) {
      try {
        runShield(s.raw, rules);
        const start = performance.now();
        for (let i = 0; i < BENCH_RUNS; i++) runShield(s.raw, rules);
        const ms = (performance.now() - start) / BENCH_RUNS;
        if (Number.isFinite(ms) && ms >= 0) out[s.nodeId] = ms;
      } catch {
        // leave this specimen without a readout instead of inventing a number
      }
    }
    if (Object.keys(out).length > 0) setMeasured((prev) => ({ ...prev, ...out }));
  }, [rules, specimens]);

  // One audio element for the life of the hero, so switching clips never leaves an old track audible.
  useEffect(() => {
    const a = new Audio();
    a.preload = "metadata";
    const onPlay = () => {
      playingRef.current = true;
      setPlaying(true);
    };
    const onPause = () => {
      // Ignore the late pause event queued while we swap clips and immediately resume playback.
      if (!a.paused) return;
      playingRef.current = false;
      setPlaying(false);
    };
    const onTime = () => setTime(Number.isFinite(a.currentTime) ? a.currentTime : 0);
    const onMeta = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) setDuration(a.duration);
    };
    const onEnded = () => {
      playingRef.current = false;
      setPlaying(false);
      setTime(0);
      try {
        a.currentTime = 0;
      } catch {
        /* ignore */
      }
    };
    const onError = () => {
      playingRef.current = false;
      setPlaying(false);
    };
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("durationchange", onMeta);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);
    audioRef.current = a;
    return () => {
      a.pause();
      a.removeAttribute("src");
      try {
        a.load();
      } catch {
        /* ignore */
      }
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("durationchange", onMeta);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, []);

  // Load the clip for the active specimen + view. If a clip was playing, the new one keeps playing.
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !src) return;
    const shouldContinue = playingRef.current;
    if (!a.paused) a.pause();
    try {
      a.src = src;
      a.load();
    } catch {
      /* ignore */
    }
    setTime(0);
    setDuration(clip && Number.isFinite(clip.durationSec) && clip.durationSec > 0 ? clip.durationSec : 0);
    if (shouldContinue) {
      const p = a.play();
      if (p) {
        p.catch(() => {
          playingRef.current = false;
          setPlaying(false);
        });
      }
    }
  }, [src, clip]);

  const scrollToId = useCallback(
    (id: string) => {
      document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    },
    [reduce],
  );

  const onAnchor = (id: string) => (e: ReactMouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    scrollToId(id);
  };

  const onTabKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(e.key) || specimens.length === 0) return;
    e.preventDefault();
    const n = specimens.length;
    let next = idx;
    if (e.key === "ArrowLeft") next = (idx - 1 + n) % n;
    if (e.key === "ArrowRight") next = (idx + 1) % n;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = n - 1;
    setTabIndex(next);
    document.getElementById(`he-tab-${specimens[next].nodeId}`)?.focus();
  };

  const dataDuration = clip && Number.isFinite(clip.durationSec) ? clip.durationSec : 0;
  const shownDuration = duration > 0 ? duration : dataDuration;
  const ratio = shownDuration > 0 ? Math.max(0, Math.min(1, time / shownDuration)) : 0;
  const leadSec = clip ? Math.max(0, clip.leadingSilenceSec) : 0;
  const leadRatio = view === "raw" && clip && shownDuration > 0 ? Math.max(0, Math.min(1, leadSec / shownDuration)) : 0;
  const peaks = clip?.peaks ?? [];
  const activeMs = active ? (measured[active.nodeId] ?? null) : null;
  const runtimeLabel = ledger.runtimeLabel ?? "...";
  const trapsLabel = ledger.traps != null ? `Inspect ${ledger.traps} traps` : "Inspect traps";

  const audioDuration = useCallback(() => {
    const a = audioRef.current;
    if (a && Number.isFinite(a.duration) && a.duration > 0) return a.duration;
    return dataDuration;
  }, [dataDuration]);

  const seekTo = useCallback((t: number) => {
    const a = audioRef.current;
    const d = a && Number.isFinite(a.duration) && a.duration > 0 ? a.duration : dataDuration;
    if (!a || d <= 0) return;
    const clamped = Math.max(0, Math.min(d, t));
    try {
      a.currentTime = clamped;
      setTime(clamped);
    } catch {
      /* metadata not ready yet */
    }
  }, [dataDuration]);

  const togglePlay = useCallback(() => {
    const a = audioRef.current;
    if (!a || !src) return;
    if (a.paused || a.ended) {
      if (a.ended) {
        try {
          a.currentTime = 0;
        } catch {
          /* ignore */
        }
      }
      const p = a.play();
      if (p) {
        p.catch(() => {
          playingRef.current = false;
          setPlaying(false);
        });
      }
    } else {
      a.pause();
    }
  }, [src]);

  const ratioFromPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return (e.clientX - rect.left) / rect.width;
  };

  const onWavePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.focus({ preventScroll: true });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    seekTo(ratioFromPointer(e) * audioDuration());
  };

  const onWavePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    seekTo(ratioFromPointer(e) * audioDuration());
  };

  const onWaveKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      togglePlay();
      return;
    }
    const d = audioDuration();
    if (d <= 0) return;
    const step = Math.max(0.25, Math.min(2, d * 0.05));
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      seekTo(Math.min(d, time + step));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      seekTo(Math.max(0, time - step));
    } else if (e.key === "Home") {
      e.preventDefault();
      seekTo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      seekTo(Math.max(0, d - 0.05));
    }
  };

  return (
    <section className="hero-editorial" aria-labelledby="he-title">
      <header className="he-topbar">
        <div className="he-topbar-inner">
          <a className="he-wordmark" href="#/" aria-label="ChaosVoice home">
            ChaosVoice
          </a>
          <nav className="he-nav" aria-label="Main">
            <a href="#demo" onClick={onAnchor("demo")}>
              Try it
            </a>
            <a href="#fixes" onClick={onAnchor("fixes")}>
              What it fixes
            </a>
            <a href="#modes" onClick={onAnchor("modes")}>
              Modes
            </a>
            <a className="he-nav-xp" href="#/experience">
              Experience
            </a>
            <a className="he-nav-dev" href="#/chaos">
              For developers
            </a>
          </nav>
          <p className="he-spec">
            <span className="he-spec-dot" aria-hidden="true" />
            <span>{runtimeLabel} SHIELD</span>
            <span className="he-spec-sep" aria-hidden="true">
              ·
            </span>
            <span>{ledger.languages} LANGS</span>
            <span className="he-spec-sep" aria-hidden="true">
              ·
            </span>
            <span>0 LLM CALLS</span>
          </p>
        </div>
      </header>

      <div className="he-body">
        <div className="he-split">
          <div className="he-left">
            <p className="he-index">
              <span className="he-index-num">01</span> <span className="he-index-sep">//</span> DETERMINISTIC TTS PREFLIGHT
            </p>
            <h1 id="he-title" className="he-title">
              Raw text breaks synthetic speech. <span className="he-title-line">We clean it before it speaks.</span>
            </h1>
            <p className="he-sub">
              Bills, WhatsApp forwards, and LLM markdown make TTS models stutter or read tags aloud. ChaosVoice intercepts
              and repairs every trap in under a millisecond.
            </p>
            <div className="he-actions">
              <a className="he-cta" href="#demo" onClick={onAnchor("demo")}>
                <span className="he-cta-sq" aria-hidden="true" />
                <span>Test a prompt</span>
                <span className="he-cta-arrow" aria-hidden="true">
                  →
                </span>
              </a>
              <a className="he-cta-link" href="#/chaos">
                {trapsLabel} <span aria-hidden="true">↗</span>
              </a>
              <a className="he-cta-link he-cta-xp" href="#/experience">
                <span className="he-cta-xp-sq" aria-hidden="true" />
                Enter the experience <span aria-hidden="true">→</span>
              </a>
            </div>

            <div className="he-ledger" role="group" aria-label="Run ledger">
              <div className="he-ledger-cell">
                <span className="he-ledger-val">{ledger.traps ?? "..."}</span>
                <span className="he-ledger-key">TRAPS</span>
              </div>
              <div className="he-ledger-cell">
                <span className="he-ledger-val">{ledger.breaks ?? "..."}</span>
                <span className="he-ledger-key">BREAKS</span>
              </div>
              <div className="he-ledger-cell">
                <span className="he-ledger-val">{ledger.languages}</span>
                <span className="he-ledger-key">LANGUAGES</span>
              </div>
              <div className="he-ledger-cell">
                <span className="he-ledger-val">{ledger.runtimeLabel ?? "..."}</span>
                <span className="he-ledger-key">RUNTIME</span>
              </div>
            </div>
          </div>

          <div className="he-right">
            <div className="he-console" role="region" aria-label="Live Audio Diff">
              <div className="he-console-head">
                <span className="he-console-title">
                  <span className="he-amber-sq" aria-hidden="true" />
                  Live Audio Diff
                </span>
                <span className="he-console-meta">Real clips · Saaras STT</span>
              </div>

              {active && clip && diff ? (
                <>
                  <div className="he-console-bar">
                    <div className="he-tabs" role="tablist" aria-label="Specimens" onKeyDown={onTabKeyDown}>
                      {specimens.map((s, i) => (
                        <button
                          key={s.nodeId}
                          id={`he-tab-${s.nodeId}`}
                          type="button"
                          role="tab"
                          aria-selected={i === idx}
                          aria-controls="he-tabpanel"
                          tabIndex={i === idx ? 0 : -1}
                          className={`he-tab ${i === idx ? "is-active" : ""}`}
                          onClick={() => setTabIndex(i)}
                        >
                          {s.tab}
                        </button>
                      ))}
                    </div>
                    <div className="he-toggle" role="group" aria-label="Audio view">
                      <button
                        type="button"
                        className={`he-toggle-btn he-toggle-raw ${view === "raw" ? "is-active" : ""}`}
                        aria-pressed={view === "raw"}
                        aria-label="Raw audio clip"
                        onClick={() => setView("raw")}
                      >
                        RAW
                      </button>
                      <button
                        type="button"
                        className={`he-toggle-btn he-toggle-shielded ${view === "shielded" ? "is-active" : ""}`}
                        aria-pressed={view === "shielded"}
                        aria-label="Shielded audio clip"
                        onClick={() => setView("shielded")}
                      >
                        SHIELDED
                      </button>
                    </div>
                  </div>

                  <div
                    className="he-console-body"
                    id="he-tabpanel"
                    role="tabpanel"
                    aria-labelledby={`he-tab-${active.nodeId}`}
                  >
                    <div className="he-spec-head">
                      <span className="he-spec-id">SPECIMEN // {active.nodeId}</span>
                      <span className="he-spec-trap">{active.trap}</span>
                    </div>

                    <p
                      ref={specimenRef}
                      className={`he-specimen is-${view}`}
                      aria-label={
                        view === "raw"
                          ? `Raw text sent to the voice model for ${active.tab}`
                          : `Shielded text sent to the voice model for ${active.tab}`
                      }
                    >
                      {diff.parts.map((part, i) => {
                        if (part.kind === "same") return <span key={i}>{part.raw}</span>;
                        if (view === "shielded") {
                          if (part.clean.trim() === "") return <span key={i}>{part.clean}</span>;
                          return (
                            <span key={i} className="he-trap">
                              {part.clean}
                            </span>
                          );
                        }
                        return (
                          <span key={i} className="he-trap">
                            {part.raw}
                            {part.annotation ? (
                              <span
                                className={`he-annot ${flipped[String(i)] ? "is-flip" : ""}`}
                                data-idx={i}
                              >
                                {part.annotation}
                              </span>
                            ) : null}
                          </span>
                        );
                      })}
                    </p>

                    <div className="he-tags" aria-label="Trap labels">
                      {diff.labels.map((label) => (
                        <span key={label} className={`he-tag is-${view}`}>
                          {label}
                        </span>
                      ))}
                    </div>

                    <div className={`he-transcript is-${view}`}>
                      <div className="he-transcript-head">
                        <span className="he-transcript-label">
                          SAARAS TRANSCRIPT // {view === "raw" ? "RAW" : "SHIELDED"}
                        </span>
                        <span className="he-transcript-meta">
                          {clip.lang} <span aria-hidden="true">·</span> WER {fmtWer(active.before.wer)}{" "}
                          <span aria-hidden="true">→</span> {fmtWer(active.after.wer)}
                        </span>
                      </div>
                      <p className="he-transcript-text" lang={clip.lang}>
                        {clip.transcript ? `“${clip.transcript}”` : "No transcript recorded for this clip."}
                      </p>
                    </div>
                  </div>

                  <div className="he-deck">
                    <div className="he-deck-row">
                      <button
                        type="button"
                        className="he-play"
                        onClick={togglePlay}
                        aria-label={playing ? "Pause clip" : "Play clip"}
                        aria-pressed={playing}
                      >
                        {playing ? <PauseGlyph /> : <PlayGlyph />}
                      </button>
                      <div className="he-wave-wrap">
                        <div
                          className={`he-wave is-${view} ${playing ? "is-playing" : ""}`}
                          role="slider"
                          tabIndex={0}
                          aria-label={view === "raw" ? "Raw clip position" : "Shielded clip position"}
                          aria-valuemin={0}
                          aria-valuemax={Math.round(shownDuration)}
                          aria-valuenow={Math.round(Math.max(0, Math.min(shownDuration, time)))}
                          aria-valuetext={`${fmtClock(time)} of ${fmtClock(shownDuration)}`}
                          onPointerDown={onWavePointerDown}
                          onPointerMove={onWavePointerMove}
                          onKeyDown={onWaveKeyDown}
                        >
                          <div className="he-bars" aria-hidden="true">
                            {peaks.map((p, i) => (
                              <span
                                key={i}
                                className={`he-bar ${(i + 0.5) / peaks.length <= ratio ? "is-played" : ""}`}
                                style={{ height: `${Math.max(8, Math.min(100, Math.round(p * 100)))}%` }}
                              />
                            ))}
                          </div>
                          {leadRatio > 0 ? (
                            <span className="he-lead" style={{ width: `${leadRatio * 100}%` }} aria-hidden="true" />
                          ) : null}
                          <span className="he-playhead" style={{ left: `${ratio * 100}%` }} aria-hidden="true" />
                        </div>
                        <div className="he-deck-meta">
                          <span className="he-time">
                            {fmtClock(time)} / {fmtClock(shownDuration)}
                          </span>
                          <span className="he-dur">
                            {view === "raw" ? "BEFORE" : "AFTER"} <span aria-hidden="true">·</span>{" "}
                            {dataDuration.toFixed(2)}S
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="he-deck-foot">
                      <span
                        className="he-readout"
                        title="Measured in this browser: one warm-up plus 25 runs of shield(text), timed with performance.now()."
                      >
                        {shieldReadout(activeMs)}
                      </span>
                      <span className="he-lead-key">
                        <span className={`he-lead-swatch ${leadSec > 0 && view === "raw" ? "" : "is-empty"}`} aria-hidden="true" />
                        LEADING SILENCE {leadSec.toFixed(2)}S
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="he-console-empty" role="status">
                  {chaos === undefined
                    ? "Loading the real before / after clips from the chaos run..."
                    : "The chaos run data is unavailable right now, so no specimen is shown."}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
