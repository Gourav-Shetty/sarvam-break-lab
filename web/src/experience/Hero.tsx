import { useEffect, useRef } from "react";
import { audioUrl } from "../lib/data";
import { EXPERIENCE_PILLS } from "../lib/experience-data";
import { useExperience } from "./context";
import { ensureGsap, gsap } from "./gsap";

export function Hero({ introDone }: { introDone: boolean }) {
  const { audio, reduce, nowPlaying, playClip, stopClip, scrollTo } = useExperience();
  const rootRef = useRef<HTMLElement | null>(null);
  const pillRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // The seven pills breathe on their own and jump with the real audio level from the analyser.
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    let t = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const level = document.hidden ? 0 : audio.getLevel();
      pillRefs.current.forEach((el, i) => {
        if (!el) return;
        const phase = i * 0.85;
        const idle = 0.5 + 0.5 * Math.sin(t * 1.15 + phase);
        const scale = 0.7 + idle * 0.12 + level * (0.5 + 0.22 * Math.sin(t * 6.2 + phase));
        el.style.setProperty("--xp-pill-scale", scale.toFixed(3));
        el.style.setProperty("--xp-pill-glow", (0.25 + level * 0.75).toFixed(3));
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [audio, reduce]);

  // Headline reveal once the gate opens.
  useEffect(() => {
    if (!introDone || reduce) return;
    ensureGsap();
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".xp-hero-line > span",
        { yPercent: 112 },
        { yPercent: 0, duration: 1.15, stagger: 0.12, ease: "power4.out", delay: 0.1 },
      );
      gsap.fromTo(
        ".xp-hero-overline, .xp-hero-sub, .xp-hero-pills, .xp-hero-cue",
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.8, stagger: 0.08, ease: "power2.out", delay: 0.25 },
      );
    }, rootRef);
    return () => ctx.revert();
  }, [introDone, reduce]);

  return (
    <section className="xp-hero" id="hero" ref={rootRef} aria-labelledby="xp-hero-title">
      <div className="xp-hero-glow" aria-hidden="true" />

      <div className="xp-hero-pills" role="group" aria-label="Real trap clips">
        {EXPERIENCE_PILLS.map((pill, i) => {
          const playing = nowPlaying.startsWith(pill.label);
          return (
            <button
              key={pill.id}
              ref={(el) => {
                pillRefs.current[i] = el;
              }}
              type="button"
              className={`xp-pill ${playing ? "is-playing" : ""}`}
              onClick={() => {
                if (playing) stopClip();
                else playClip(audioUrl(pill.clip), `${pill.label} · ${pill.trap}`);
              }}
              aria-label={playing ? `Stop ${pill.label} clip` : `Play ${pill.label} clip: ${pill.trap}`}
              aria-pressed={playing}
            >
              <span className="xp-pill-shape" aria-hidden="true" />
              <span className="xp-pill-label">{pill.label}</span>
            </button>
          );
        })}
      </div>

      <p className="xp-hero-overline">For bills, WhatsApp forwards &amp; LLM markdown</p>
      <h1 id="xp-hero-title" className="xp-hero-title">
        <span className="xp-hero-line">
          <span>Raw text breaks</span>
        </span>
        <span className="xp-hero-line xp-hero-line-accent">
          <span>Synthetic speech.</span>
        </span>
      </h1>
      <p className="xp-hero-sub">We clean it before it speaks.</p>

      <div className="xp-hero-now" aria-live="polite">
        {nowPlaying ? (
          <>
            <span className="xp-eq is-live" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span>Now playing // {nowPlaying}</span>
            <button type="button" className="xp-hero-stop" onClick={stopClip}>
              Stop
            </button>
          </>
        ) : (
          <span className="xp-hero-hint">Tap a pill to hear a real trap</span>
        )}
      </div>

      <button type="button" className="xp-hero-cue" onClick={() => scrollTo("intro")} aria-label="Scroll to the problem">
        <span>Scroll</span>
        <span className="xp-hero-cue-line" aria-hidden="true" />
      </button>
    </section>
  );
}
