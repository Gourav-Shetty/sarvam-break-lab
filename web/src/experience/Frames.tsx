import { useEffect, useRef } from "react";
import { EXPERIENCE_FRAMES, experienceAsset } from "../lib/experience-data";
import { useExperience } from "./context";
import { ensureGsap, gsap } from "./gsap";

export function Frames() {
  const { openFilm, reduce } = useExperience();
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (reduce) return;
    ensureGsap();
    const mm = gsap.matchMedia();
    mm.add("(min-width: 768px)", () => {
      gsap.utils.toArray<HTMLElement>(".xp-frame-wrap").forEach((el, i) => {
        gsap.fromTo(
          el,
          { y: i % 2 === 0 ? 34 : -18 },
          {
            y: i % 2 === 0 ? -34 : 18,
            ease: "none",
            scrollTrigger: { trigger: rootRef.current, start: "top bottom", end: "bottom top", scrub: true },
          },
        );
      });
    });
    return () => mm.revert();
  }, [reduce]);

  return (
    <section className="xp-frames" id="frames" ref={rootRef} aria-labelledby="xp-frames-title">
      <p className="xp-eyebrow">[ frames from the film ]</p>
      <h2 id="xp-frames-title" className="xp-sr-only">
        Frames from the film
      </h2>
      <div className="xp-frames-grid">
        {EXPERIENCE_FRAMES.map((f) => (
          <div className="xp-frame-wrap" key={f.file}>
            <button
              type="button"
              className="xp-frame"
              onClick={openFilm}
              aria-label={`Play the film with sound (${f.caption})`}
            >
              <img src={experienceAsset(f.file)} alt="" loading="lazy" decoding="async" />
              <span className="xp-frame-cap">{f.caption}</span>
            </button>
          </div>
        ))}
      </div>
      <p className="xp-frames-note">
        8 frames from the 67 second film. Click any frame to watch it with sound.{" "}
        <a href="https://youtu.be/ZlSAupb2uJo" target="_blank" rel="noreferrer">
          Watch on YouTube ↗
        </a>
      </p>
    </section>
  );
}
