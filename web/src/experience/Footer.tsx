import { useEffect, useRef } from "react";
import { RAILWAY_APP_URL, isMirror, tryHref } from "../lib/links";
import { useExperience } from "./context";
import { ensureGsap, gsap } from "./gsap";

export function Footer() {
  const { scrollTo, reduce } = useExperience();
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (reduce) return;
    ensureGsap();
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".xp-footer-word",
        { yPercent: 40, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 1,
          ease: "power3.out",
          scrollTrigger: { trigger: ".xp-footer-word", start: "top 100%" },
        },
      );
      gsap.fromTo(
        ".xp-footer-bars i",
        { scaleY: 0.1 },
        {
          scaleY: 1,
          duration: 0.7,
          stagger: 0.08,
          ease: "back.out(1.6)",
          scrollTrigger: { trigger: ".xp-footer-word", start: "top 100%" },
        },
      );
    }, rootRef);
    return () => ctx.revert();
  }, [reduce]);

  return (
    <footer className="xp-footer" ref={rootRef}>
      <div className="xp-footer-grid">
        <div>
          <p className="xp-footer-strong">ChaosVoice</p>
          <p>Paste it. Hear it right.</p>
          <p>©2026</p>
        </div>
        <div>
          <p>
            <a href={tryHref()}>[ Try the app ]</a>
          </p>
          <p>
            <a href="#/chaos">[ For developers ]</a>
          </p>
          <p>
            <a href="#/board">[ Break board ]</a>
          </p>
          {isMirror() ? (
            <p>
              <a href={RAILWAY_APP_URL} target="_blank" rel="noreferrer">
                [ Railway live ]
              </a>
            </p>
          ) : null}
        </div>
        <div>
          <p>
            <a href="https://github.com/Gourav-Shetty/sarvam-break-lab" target="_blank" rel="noreferrer">
              [ GitHub ]
            </a>
          </p>
          <p>
            <a href="https://youtu.be/ZlSAupb2uJo" target="_blank" rel="noreferrer">
              [ 67 s film ]
            </a>
          </p>
          <p>
            <button type="button" className="xp-footer-top" onClick={() => scrollTo("hero")}>
              [ Back to top ]
            </button>
          </p>
        </div>
        <div>
          <p>Built for Sarvam Year-End Hackathon 2026 · Beta Testers track.</p>
          <p>Reference study: dkton.at.</p>
        </div>
      </div>
      <div className="xp-footer-word" aria-hidden="true">
        <span>Chaos</span>
        <span className="xp-footer-bars">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span>Voice</span>
        <span className="xp-footer-dot">.</span>
      </div>
    </footer>
  );
}
