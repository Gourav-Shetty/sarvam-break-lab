import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { audioUrl } from "../lib/data";
import { EXPERIENCE_SERVICES, experienceAsset, type ExperienceService } from "../lib/experience-data";
import { useExperience } from "./context";
import { ensureGsap, gsap } from "./gsap";

const COLUMN_STILLS = [
  "02-one-sentence.webp",
  "03-attack-tree.webp",
  "04-prism.webp",
  "05-heal-70-30.webp",
  "06-five-fixes.webp",
  "07-shield.webp",
  "08-ten-languages.webp",
];

export function Shield() {
  const { audio, soundOn, reduce, playClip, stopClip } = useExperience();
  const rootRef = useRef<HTMLElement | null>(null);
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    if (reduce) return;
    ensureGsap();
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".xp-col-bar",
        { scaleY: 0.12 },
        {
          scaleY: 1,
          stagger: 0.07,
          ease: "none",
          scrollTrigger: { trigger: ".xp-cols", start: "top 82%", end: "center 45%", scrub: true },
        },
      );
      gsap.fromTo(
        ".xp-col-media",
        { yPercent: -4 },
        {
          yPercent: 4,
          ease: "none",
          scrollTrigger: { trigger: ".xp-cols", start: "top bottom", end: "bottom top", scrub: true },
        },
      );
    }, rootRef);
    return () => ctx.revert();
  }, [reduce]);

  const coarse = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  const start = (s: ExperienceService) => {
    setActiveId(s.id);
    playClip(audioUrl(s.clip), s.title, { loop: true, volume: 0.9 });
  };

  const stop = (s: ExperienceService) => {
    setActiveId((cur) => (cur === s.id ? "" : cur));
    if (audio.playingUrl === audioUrl(s.clip)) stopClip();
  };

  const onEnter = (s: ExperienceService) => {
    if (reduce || coarse()) return;
    setActiveId(s.id);
    if (soundOn) playClip(audioUrl(s.clip), s.title, { loop: true, volume: 0.9 });
  };

  const onLeave = (s: ExperienceService) => {
    if (reduce || coarse()) return;
    setActiveId((cur) => (cur === s.id ? "" : cur));
    if (audio.playingUrl === audioUrl(s.clip)) stopClip();
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>, s: ExperienceService) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (activeId === s.id) stop(s);
    else start(s);
  };

  return (
    <section className="xp-shield" id="shield" ref={rootRef} aria-labelledby="xp-shield-title">
      <div className="xp-shield-head">
        <p className="xp-eyebrow">[ what it does ]</p>
        <h2 id="xp-shield-title" className="xp-sr-only">
          What ChaosVoice does
        </h2>
      </div>

      <div className="xp-cols" aria-hidden="true">
        {COLUMN_STILLS.map((file, i) => (
          <div className="xp-col" key={file}>
            <div className="xp-col-media">
              <img src={experienceAsset(`experience/film/${file}`)} alt="" loading="lazy" decoding="async" />
            </div>
            <span className="xp-col-bar" style={{ transitionDelay: `${i * 30}ms` }} />
          </div>
        ))}
      </div>

      <div className="xp-services">
        {EXPERIENCE_SERVICES.map((s) => {
          const on = activeId === s.id;
          return (
            <div
              key={s.id}
              className={`xp-service ${on ? "is-on" : ""}`}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${on ? "Stop" : "Play"} ${s.title} sample`}
              onPointerEnter={() => onEnter(s)}
              onPointerLeave={() => onLeave(s)}
              onFocus={() => onEnter(s)}
              onBlur={() => onLeave(s)}
              onClick={() => (on ? stop(s) : start(s))}
              onKeyDown={(e) => onKey(e, s)}
            >
              <div className="xp-service-band" aria-hidden="true">
                <div className="xp-service-marquee">
                  <span>{s.marquee.repeat(4)}</span>
                  <span>{s.marquee.repeat(4)}</span>
                </div>
              </div>
              <div className="xp-service-main">
                <span className="xp-service-index">{s.index}</span>
                <h3 className="xp-service-title">{s.title}</h3>
                <p className="xp-service-copy">{s.copy}</p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="xp-services-note">Three moves, one loop. Break it, heal it, prove it.</p>
    </section>
  );
}
