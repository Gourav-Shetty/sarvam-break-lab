import { useEffect, useRef } from "react";
import { EXPERIENCE_FILM, EXPERIENCE_FILM_POSTER, experienceAsset } from "../lib/experience-data";
import { useExperience } from "./context";
import { ensureGsap, gsap } from "./gsap";

const PEGEL = 7;

export function Showreel() {
  const { reduce, openFilm } = useExperience();
  const rootRef = useRef<HTMLElement | null>(null);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Level-meter bars: gentle idle wave plus how much of the section is on screen.
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    let t = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const el = rootRef.current;
      let visible = 0.5;
      if (el) {
        const r = el.getBoundingClientRect();
        visible = Math.max(0, Math.min(1, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
      }
      barRefs.current.forEach((bar, i) => {
        if (!bar) return;
        const wave = 0.5 + 0.5 * Math.sin(t * 1.35 + i * 0.82);
        const fast = 0.5 + 0.5 * Math.sin(t * 3.1 + i * 1.7);
        const scale = 0.24 + wave * 0.22 + visible * 0.2 + fast * 0.08;
        bar.style.setProperty("--xp-pegel", Math.max(0.14, Math.min(1, scale)).toFixed(3));
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  // Pin the showreel on desktop and let the title settle while the film plays behind it.
  useEffect(() => {
    if (reduce) return;
    ensureGsap();
    const mm = gsap.matchMedia();
    mm.add("(min-width: 768px)", () => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: rootRef.current,
          start: "top top",
          end: "+=70%",
          pin: true,
          scrub: true,
          anticipatePin: 1,
        },
      });
      tl.fromTo(".xp-showreel-title", { scale: 0.82, yPercent: 10 }, { scale: 1, yPercent: 0, ease: "none" }, 0);
    });
    return () => mm.revert();
  }, [reduce]);

  return (
    <section className="xp-showreel" id="showreel" ref={rootRef} aria-labelledby="xp-showreel-title">
      <div className="xp-showreel-media" aria-hidden="true">
        <video
          className="xp-showreel-video"
          data-src={experienceAsset(EXPERIENCE_FILM)}
          poster={experienceAsset(EXPERIENCE_FILM_POSTER)}
          muted
          loop
          playsInline
          preload="none"
          tabIndex={-1}
        />
      </div>

      <div className="xp-pegel" aria-hidden="true">
        {Array.from({ length: PEGEL }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            className="xp-pegel-bar"
          />
        ))}
      </div>

      <h2 id="xp-showreel-title" className="xp-showreel-title">
        Showreel
      </h2>
      <p className="xp-showreel-hint">Click — with sound</p>

      <button
        type="button"
        className="xp-showreel-hit"
        onClick={openFilm}
        aria-label="Play the 67 second ChaosVoice film with sound"
      />
    </section>
  );
}
