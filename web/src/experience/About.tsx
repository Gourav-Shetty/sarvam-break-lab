import { useEffect, useRef } from "react";
import { experienceAsset } from "../lib/experience-data";
import { ensureGsap, gsap } from "./gsap";

type Token = { t: "w"; text: string; accent?: boolean } | { t: "win"; file: string };

const TOKENS: Token[] = [
  { t: "w", text: "Bills," },
  { t: "w", text: "WhatsApp" },
  { t: "w", text: "forwards" },
  { t: "w", text: "and" },
  { t: "w", text: "LLM" },
  { t: "w", text: "markdown" },
  { t: "w", text: "make" },
  { t: "w", text: "TTS" },
  { t: "w", text: "models" },
  { t: "w", text: "stutter", accent: true },
  { t: "w", text: "or" },
  { t: "w", text: "read" },
  { t: "w", text: "tags" },
  { t: "w", text: "aloud." },
  { t: "win", file: "02-one-sentence.webp" },
  { t: "w", text: "ChaosVoice" },
  { t: "win", file: "13-break-it-yourself.webp" },
  { t: "w", text: "intercepts" },
  { t: "w", text: "and" },
  { t: "w", text: "repairs" },
  { t: "w", text: "every" },
  { t: "w", text: "trap" },
  { t: "win", file: "05-heal-70-30.webp" },
  { t: "w", text: "in" },
  { t: "w", text: "under" },
  { t: "w", text: "a" },
  { t: "w", text: "millisecond.", accent: true },
  { t: "win", file: "07-shield.webp" },
];

export function About() {
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ensureGsap();
    const ctx = gsap.context(() => {
      const words = gsap.utils.toArray<HTMLElement>(".xp-word");
      gsap.set(words, { opacity: 0.16 });
      gsap.to(words, {
        opacity: 1,
        stagger: 0.06,
        ease: "none",
        scrollTrigger: { trigger: rootRef.current, start: "top 72%", end: "bottom 62%", scrub: true },
      });
      gsap.fromTo(
        ".xp-about-window",
        { scale: 0.55, opacity: 0.4 },
        {
          scale: 1,
          opacity: 1,
          stagger: 0.08,
          ease: "none",
          scrollTrigger: { trigger: rootRef.current, start: "top 70%", end: "center 55%", scrub: true },
        },
      );
    }, rootRef);
    return () => ctx.revert();
  }, []);

  return (
    <section className="xp-about" id="intro" ref={rootRef} aria-labelledby="xp-about-title">
      <p className="xp-eyebrow">[ the problem ]</p>
      <h2 id="xp-about-title" className="xp-sr-only">
        The problem
      </h2>
      <p className="xp-about-text">
        {TOKENS.map((tok, i) =>
          tok.t === "w" ? (
            <span key={i} className={`xp-word ${tok.accent ? "xp-accent" : ""}`}>
              {tok.text}
            </span>
          ) : (
            <span key={i} className="xp-about-window" aria-hidden="true">
              <img src={experienceAsset(`experience/film/${tok.file}`)} alt="" loading="lazy" decoding="async" />
            </span>
          ),
        )}
      </p>
    </section>
  );
}
