import { useEffect, useRef, useState } from "react";
import { ensureGsap, gsap } from "./gsap";

interface GateProps {
  onEnter: (withSound: boolean) => void;
  onGone: () => void;
  reduce: boolean;
}

/** Intro gate: black overlay, huge yellow CHAOS / VOICE, enter with or without sound. */
export function Gate({ onEnter, onGone, reduce }: GateProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const enterRef = useRef<HTMLButtonElement | null>(null);
  const leavingRef = useRef(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (reduce) return;
    ensureGsap();
    const ctx = gsap.context(() => {
      gsap.from(".xp-gate-line", { yPercent: 115, duration: 1.05, stagger: 0.1, ease: "power4.out", delay: 0.08 });
      gsap.from(".xp-gate-overline, .xp-gate-sub, .xp-gate-actions, .xp-gate-foot", {
        opacity: 0,
        y: 14,
        duration: 0.7,
        stagger: 0.08,
        ease: "power2.out",
        delay: 0.35,
      });
      gsap.from(".xp-gate-badge", { xPercent: 110, duration: 0.8, ease: "power3.out", delay: 0.5 });
    }, rootRef);
    const t = window.setTimeout(() => enterRef.current?.focus({ preventScroll: true }), 80);
    return () => {
      window.clearTimeout(t);
      ctx.revert();
    };
  }, [reduce]);

  const handle = (withSound: boolean) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    onEnter(withSound);
    if (reduce) {
      onGone();
      return;
    }
    ensureGsap();
    const el = rootRef.current;
    if (!el) {
      onGone();
      return;
    }
    gsap.to(el.querySelectorAll(".xp-gate-inner"), { scale: 1.06, duration: 0.75, ease: "power2.in" });
    gsap.to(el, { opacity: 0, duration: 0.75, ease: "power2.inOut", onComplete: onGone });
  };

  return (
    <div
      ref={rootRef}
      className={`xp-gate ${leaving ? "is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="xp-gate-title"
    >
      <h1 id="xp-gate-title" className="xp-sr-only">
        ChaosVoice, the experience
      </h1>
      <div className="xp-gate-bokeh" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className="xp-gate-inner">
        <p className="xp-gate-overline">Deterministic TTS preflight</p>
        <div className="xp-gate-name" aria-hidden="true">
          <span className="xp-gate-line-mask">
            <span className="xp-gate-line">Chaos</span>
          </span>
          <span className="xp-gate-line-mask">
            <span className="xp-gate-line xp-gate-line-bottom">Voice</span>
          </span>
        </div>
        <p className="xp-gate-sub">For bills, WhatsApp forwards &amp; LLM markdown</p>
        <div className="xp-gate-actions">
          <button
            ref={enterRef}
            type="button"
            className="xp-bracket-btn xp-gate-enter"
            onClick={() => handle(true)}
            disabled={leaving}
          >
            <span className="xp-bracket tl" aria-hidden="true" />
            <span className="xp-bracket tr" aria-hidden="true" />
            <span className="xp-bracket bl" aria-hidden="true" />
            <span className="xp-bracket br" aria-hidden="true" />
            <span className="xp-bracket-text">Enter the experience</span>
          </button>
          <button type="button" className="xp-gate-skip" onClick={() => handle(false)} disabled={leaving}>
            Enter without sound
          </button>
        </div>
      </div>

      <div className="xp-gate-badge" aria-hidden="true">
        <img
          className="xp-gate-badge-mark"
          src={`${import.meta.env.BASE_URL}logo-chaos.png`}
          alt=""
          draggable={false}
        />
        <span className="xp-gate-badge-bottom">Beta testers 2026</span>
      </div>
      <p className="xp-gate-foot">Sarvam Year-End Hackathon · 2026</p>
    </div>
  );
}
