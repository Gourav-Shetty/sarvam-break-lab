import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { audioUrl } from "../lib/data";
import { EXPERIENCE_FILM, experienceAsset, type ExperienceBreak } from "../lib/experience-data";

function useModalLock(onClose: () => void, panelRef: RefObject<HTMLDivElement | null>) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("xp-modal-open");
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el.tagName === "VIDEO");
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      root.classList.remove("xp-modal-open");
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [panelRef]);
}

export function FilmLightbox({ onClose }: { onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useModalLock(onClose, panelRef);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      const v = videoRef.current;
      if (v) {
        v.pause();
        v.removeAttribute("src");
        try {
          v.load();
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  return (
    <div
      className="xp-modal xp-film-modal"
      role="dialog"
      aria-modal="true"
      aria-label="ChaosVoice film"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="xp-modal-panel" ref={panelRef}>
        <button ref={closeRef} type="button" className="xp-modal-close" onClick={onClose} aria-label="Close film">
          ✕
        </button>
        <video
          ref={videoRef}
          data-video-managed
          src={experienceAsset(EXPERIENCE_FILM)}
          poster={experienceAsset("experience/film/01-brand.webp")}
          controls
          autoPlay
          playsInline
          preload="auto"
        />
        <div className="xp-film-modal-bar">
          <span>ChaosVoice — the 67 second film</span>
          <a href="https://youtu.be/ZlSAupb2uJo" target="_blank" rel="noreferrer">
            Watch on YouTube ↗
          </a>
        </div>
      </div>
    </div>
  );
}

interface Clip {
  label: string;
  url: string;
  peaks: number[];
  durationSec: number;
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function ClipPlayer({ item }: { item: ExperienceBreak }) {
  const clips = useMemo<Clip[]>(() => {
    const list: Clip[] = [];
    if (item.healed && item.beforeAudioFile && item.afterAudioFile) {
      list.push({
        label: "RAW",
        url: audioUrl(item.beforeAudioFile),
        peaks: item.beforePeaks,
        durationSec: item.beforeDurationSec ?? 0,
      });
      list.push({
        label: "SHIELDED",
        url: audioUrl(item.afterAudioFile),
        peaks: item.afterPeaks,
        durationSec: item.afterDurationSec ?? 0,
      });
    } else {
      list.push({ label: "RAW", url: audioUrl(item.audioFile), peaks: item.peaks, durationSec: item.durationSec });
    }
    return list;
  }, [item]);

  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(clips[0]?.durationSec ?? 0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clip = clips[Math.min(idx, clips.length - 1)] ?? clips[0];

  useEffect(() => {
    const a = new Audio();
    a.preload = "metadata";
    audioRef.current = a;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => setTime(Number.isFinite(a.currentTime) ? a.currentTime : 0);
    const onMeta = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) setDur(a.duration);
    };
    const onEnd = () => {
      setPlaying(false);
      setTime(0);
      try {
        a.currentTime = 0;
      } catch {
        /* ignore */
      }
    };
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("durationchange", onMeta);
    a.addEventListener("ended", onEnd);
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
      a.removeEventListener("ended", onEnd);
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (!a || !clip) return;
    a.pause();
    try {
      a.src = clip.url;
      a.load();
    } catch {
      /* ignore */
    }
    setTime(0);
    setPlaying(false);
    setDur(clip.durationSec > 0 ? clip.durationSec : 0);
  }, [clip]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a || !clip) return;
    if (a.paused || a.ended) {
      if (a.ended) {
        try {
          a.currentTime = 0;
        } catch {
          /* ignore */
        }
      }
      const p = a.play();
      if (p && typeof p.catch === "function") p.catch(() => setPlaying(false));
    } else {
      a.pause();
    }
  };

  const seekRatio = (ratio: number) => {
    const a = audioRef.current;
    if (!a || dur <= 0) return;
    const t = Math.max(0, Math.min(dur, ratio * dur));
    try {
      a.currentTime = t;
      setTime(t);
    } catch {
      /* ignore */
    }
  };

  const onWavePointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    seekRatio((e.clientX - rect.left) / rect.width);
  };

  const ratio = dur > 0 ? Math.max(0, Math.min(1, time / dur)) : 0;
  const peaks = clip?.peaks ?? [];

  return (
    <div className="xp-clip">
      {clips.length > 1 ? (
        <div className="xp-clip-tabs" role="group" aria-label="Clip version">
          {clips.map((c, i) => (
            <button
              key={c.label}
              type="button"
              className={`xp-clip-tab ${i === idx ? "is-active" : ""}`}
              aria-pressed={i === idx}
              onClick={() => setIdx(i)}
            >
              {c.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="xp-clip-row">
        <button
          type="button"
          className="xp-clip-play"
          onClick={toggle}
          aria-label={playing ? "Pause clip" : "Play clip"}
          aria-pressed={playing}
        >
          {playing ? (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect x="3.2" y="2.4" width="3.4" height="11.2" fill="currentColor" />
              <rect x="9.4" y="2.4" width="3.4" height="11.2" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 2.2v11.6L13.6 8 4 2.2Z" fill="currentColor" />
            </svg>
          )}
        </button>
        <div
          className="xp-clip-wave"
          role="slider"
          tabIndex={0}
          aria-label={`${clip?.label ?? "Clip"} position`}
          aria-valuemin={0}
          aria-valuemax={Math.round(dur)}
          aria-valuenow={Math.round(Math.max(0, Math.min(dur, time)))}
          aria-valuetext={`${fmtClock(time)} of ${fmtClock(dur)}`}
          onPointerDown={onWavePointer}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              toggle();
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              seekRatio(Math.min(1, ratio + 0.05));
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              seekRatio(Math.max(0, ratio - 0.05));
            } else if (e.key === "Home") {
              e.preventDefault();
              seekRatio(0);
            } else if (e.key === "End") {
              e.preventDefault();
              seekRatio(0.98);
            }
          }}
        >
          {peaks.map((p, i) => (
            <i
              key={i}
              className={(i + 0.5) / Math.max(1, peaks.length) <= ratio ? "is-played" : ""}
              style={{ height: `${Math.max(8, Math.min(100, Math.round(p * 100)))}%` }}
            />
          ))}
        </div>
        <span className="xp-clip-time">
          {fmtClock(time)} / {fmtClock(dur)}
        </span>
      </div>
    </div>
  );
}

export function BreakModal({ item, onClose }: { item: ExperienceBreak; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useModalLock(onClose, panelRef);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className="xp-modal xp-break-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="xp-break-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="xp-modal-panel" ref={panelRef} data-lenis-prevent>
        <button ref={closeRef} type="button" className="xp-modal-close" onClick={onClose} aria-label="Close evidence">
          ✕
        </button>
        <p className="xp-eyebrow">[ break evidence // {item.nodeId} ]</p>
        <h2 id="xp-break-modal-title" className="xp-break-modal-title">
          {item.title}
        </h2>
        <div className="xp-break-modal-tags">
          {item.tags.map((t) => (
            <span key={t} className="xp-tag">
              {t}
            </span>
          ))}
        </div>

        <div className="xp-feature-meta xp-break-modal-meta">
          <div className="xp-meta-cell">
            <span className="xp-meta-label">Score</span>
            <span className="xp-meta-value">{item.score} / 100</span>
          </div>
          <div className="xp-meta-cell">
            <span className="xp-meta-label">WER</span>
            <span className="xp-meta-value">
              {item.healed
                ? `${item.beforeWer == null ? "n/a" : item.beforeWer.toFixed(2)} → ${item.afterWer == null ? "n/a" : item.afterWer.toFixed(2)}`
                : item.wer == null
                  ? "n/a"
                  : item.wer.toFixed(2)}
            </span>
          </div>
          <div className="xp-meta-cell">
            <span className="xp-meta-label">Duration</span>
            <span className="xp-meta-value">
              {item.healed
                ? `${item.beforeDurationSec == null ? "n/a" : item.beforeDurationSec.toFixed(2) + "s"} → ${item.afterDurationSec == null ? "n/a" : item.afterDurationSec.toFixed(2) + "s"}`
                : `${item.durationSec.toFixed(2)}s`}
            </span>
          </div>
          <div className="xp-meta-cell">
            <span className="xp-meta-label">Generation</span>
            <span className="xp-meta-value">GEN {item.generation}</span>
          </div>
          <div className="xp-meta-cell xp-meta-wide">
            <span className="xp-meta-label">Rules applied</span>
            <span className="xp-meta-value">{item.ruleIds.length > 0 ? item.ruleIds.join(", ") : "n/a"}</span>
          </div>
          <div className="xp-meta-cell">
            <span className="xp-meta-label">Shield pass</span>
            <span className="xp-meta-value">{item.elapsedMs != null ? `${item.elapsedMs.toFixed(2)} ms` : "n/a"}</span>
          </div>
        </div>

        <ClipPlayer item={item} />
        <p className="xp-break-clip-note">
          {item.healed
            ? "The shielded clip reads the shielded text: tags are stripped, the words between them are kept."
            : "Raw clip only. The shielded text is computed live in the SHIELD console."}
        </p>

        <div className="xp-break-modal-cols">
          <div>
            <p className="xp-meta-label">Raw text sent to the voice model</p>
            <pre className="xp-break-text">{item.text}</pre>
          </div>
          <div>
            <p className="xp-meta-label">Saaras transcript of the raw clip</p>
            <p className="xp-break-transcript">{item.transcript || "No transcript recorded."}</p>
            <p className="xp-meta-label xp-break-trap-label">Trap</p>
            <p className="xp-break-trap">{item.trap}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
