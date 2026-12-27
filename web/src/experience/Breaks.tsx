import { useEffect, useRef, useState } from "react";
import { audioUrl } from "../lib/data";
import {
  EXPERIENCE_FILM,
  EXPERIENCE_FILM_POSTER,
  experienceAsset,
  type ExperienceBreak,
} from "../lib/experience-data";
import { useExperience } from "./context";
import { ensureGsap, gsap } from "./gsap";

function fmtWer(v: number | null): string {
  return v == null ? "n/a" : v.toFixed(2);
}

function fmtSec(v: number | null | undefined): string {
  return v == null ? "n/a" : `${v.toFixed(2)}s`;
}

function Wave({ peaks, count = 48 }: { peaks: number[]; count?: number }) {
  const bars = peaks.slice(0, count);
  return (
    <span className="xp-break-wave" aria-hidden="true">
      {bars.map((p, i) => (
        <i
          key={i}
          style={{
            height: `${Math.max(8, Math.min(100, Math.round(p * 100)))}%`,
            animationDelay: `${(i % 7) * -0.11}s`,
          }}
        />
      ))}
    </span>
  );
}

export function Breaks({ breaks, loading }: { breaks: ExperienceBreak[]; loading: boolean }) {
  const { audio, soundOn, nowPlaying, playClip, playSequence, stopClip, openBreak, reduce } = useExperience();
  const rootRef = useRef<HTMLElement | null>(null);
  const [hoverId, setHoverId] = useState("");

  useEffect(() => {
    if (reduce || breaks.length === 0) return;
    ensureGsap();
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".xp-feature-title",
        { yPercent: 26, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.9,
          ease: "power3.out",
          scrollTrigger: { trigger: ".xp-feature", start: "top 78%" },
        },
      );
      gsap.fromTo(
        ".xp-break-row",
        { opacity: 0, y: 22 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.05,
          ease: "power2.out",
          scrollTrigger: { trigger: ".xp-break-list", start: "top 84%" },
        },
      );
    }, rootRef);
    return () => ctx.revert();
  }, [reduce, breaks.length]);

  const coarse = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  const feature = breaks[0] ?? null;
  const rest = breaks.slice(1);
  const featurePlaying = nowPlaying === "RAW" || nowPlaying === "SHIELDED";

  const playFeature = () => {
    if (!feature) return;
    if (featurePlaying) {
      stopClip();
      return;
    }
    if (feature.healed && feature.beforeAudioFile && feature.afterAudioFile) {
      playSequence([audioUrl(feature.beforeAudioFile), audioUrl(feature.afterAudioFile)], ["RAW", "SHIELDED"]);
    } else {
      playClip(audioUrl(feature.audioFile), "RAW", { volume: 0.9 });
    }
  };

  const rowEnter = (b: ExperienceBreak) => {
    if (reduce || coarse() || !soundOn) return;
    setHoverId(b.nodeId);
    playClip(audioUrl(b.audioFile), b.title, { volume: 0.85 });
  };

  const rowLeave = (b: ExperienceBreak) => {
    if (reduce || coarse()) return;
    setHoverId((cur) => (cur === b.nodeId ? "" : cur));
    if (audio.playingUrl === audioUrl(b.audioFile)) stopClip();
  };

  return (
    <section className="xp-breaks" id="breaks" ref={rootRef} aria-labelledby="xp-breaks-title">
      <div className="xp-breaks-head">
        <div>
          <p className="xp-eyebrow">[ the evidence ]</p>
          <h2 id="xp-breaks-title" className="xp-h2">
            Breaks<span className="xp-dot">.</span>
          </h2>
        </div>
        <p className="xp-breaks-note">
          13 real breaks from the 54-node attack tree. Hover to hear the raw clip. Click for the text, the transcript and
          the score.
        </p>
      </div>

      {loading ? (
        <p className="xp-breaks-empty" role="status">
          Loading the real breaks from the chaos run...
        </p>
      ) : !feature ? (
        <p className="xp-breaks-empty" role="status">
          The chaos run data is unavailable right now, so no breaks are shown.
        </p>
      ) : (
        <>
          <article className="xp-feature" aria-labelledby="xp-feature-title">
            <div className="xp-feature-visual">
              <video
                data-src={experienceAsset(EXPERIENCE_FILM)}
                poster={experienceAsset("experience/film/02-one-sentence.webp")}
                muted
                loop
                playsInline
                preload="none"
                aria-hidden="true"
                tabIndex={-1}
              />
              <span className="xp-feature-kicker">Featured break // {feature.nodeId}</span>
              <div className="xp-feature-tags">
                {feature.tags.map((t) => (
                  <span key={t} className="xp-tag">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <h3 id="xp-feature-title" className="xp-feature-title">
              {feature.title}
            </h3>

            <div className="xp-feature-meta">
              <div className="xp-meta-cell">
                <span className="xp-meta-label">Score</span>
                <span className="xp-meta-value">{feature.score} / 100</span>
              </div>
              <div className="xp-meta-cell">
                <span className="xp-meta-label">WER</span>
                <span className="xp-meta-value">
                  {feature.healed
                    ? `${fmtWer(feature.beforeWer)} → ${fmtWer(feature.afterWer)}`
                    : fmtWer(feature.wer)}
                </span>
              </div>
              <div className="xp-meta-cell">
                <span className="xp-meta-label">Duration</span>
                <span className="xp-meta-value">
                  {feature.healed
                    ? `${fmtSec(feature.beforeDurationSec)} → ${fmtSec(feature.afterDurationSec)}`
                    : fmtSec(feature.durationSec)}
                </span>
              </div>
              <div className="xp-meta-cell">
                <span className="xp-meta-label">Shield pass</span>
                <span className="xp-meta-value">
                  {feature.elapsedMs != null ? `${feature.elapsedMs.toFixed(2)} ms` : "n/a"}
                </span>
              </div>
              <div className="xp-meta-cell xp-meta-wide">
                <span className="xp-meta-label">Rules applied</span>
                <span className="xp-meta-value">{feature.ruleIds.length > 0 ? feature.ruleIds.join(", ") : "n/a"}</span>
              </div>
              <div className="xp-meta-cell">
                <span className="xp-meta-label">Generation</span>
                <span className="xp-meta-value">GEN {feature.generation}</span>
              </div>
            </div>

            <div className="xp-feature-actions">
              <button type="button" className="xp-btn-solid" onClick={playFeature} aria-pressed={featurePlaying}>
                {featurePlaying ? "Stop" : "Hear the difference"}
              </button>
              <button type="button" className="xp-btn-ghost" onClick={() => openBreak(feature)}>
                Open evidence
              </button>
              <span className="xp-feature-now" aria-live="polite">
                {featurePlaying
                  ? `Now playing // ${nowPlaying}`
                  : feature.healed
                    ? "Raw clip, then the shielded clip"
                    : "Raw clip"}
              </span>
            </div>
          </article>

          <div className="xp-break-list">
            {rest.map((b) => (
              <button
                key={b.nodeId}
                type="button"
                className={`xp-break-row ${hoverId === b.nodeId ? "is-hover" : ""}`}
                onClick={() => openBreak(b)}
                onPointerEnter={() => rowEnter(b)}
                onPointerLeave={() => rowLeave(b)}
                onFocus={() => rowEnter(b)}
                onBlur={() => rowLeave(b)}
                aria-label={`Open ${b.title} evidence`}
              >
                <span className="xp-break-title">{b.title}</span>
                <Wave peaks={b.peaks} />
                <span className="xp-break-credits">
                  <span className="xp-break-credit-main">
                    Score {b.score} · WER {fmtWer(b.wer)}
                  </span>
                  <span>
                    {b.durationSec.toFixed(2)}s · GEN {b.generation}
                    {b.healed ? " · healed" : ""}
                  </span>
                </span>
                <span className="xp-break-tags">
                  {b.tags.map((t) => (
                    <span key={t} className="xp-tag">
                      {t}
                    </span>
                  ))}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
