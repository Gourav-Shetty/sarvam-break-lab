import { useEffect, useState } from "react";
import { tryHref } from "../lib/links";
import { useExperience } from "./context";

const LINKS = [
  { id: "intro", label: "Intro" },
  { id: "shield", label: "Shield" },
  { id: "showreel", label: "Showreel" },
  { id: "breaks", label: "Breaks" },
  { id: "faq", label: "FAQ" },
];

function XpMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M17.6 6.1A8.2 8.2 0 1 0 17.6 17.9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <rect x="10.2" y="9.2" width="1.8" height="5.6" rx="0.9" fill="currentColor" />
      <rect x="13.3" y="7.2" width="1.8" height="9.6" rx="0.9" fill="currentColor" />
      <rect x="16.4" y="9.8" width="1.8" height="4.4" rx="0.9" fill="currentColor" />
    </svg>
  );
}

function Brackets() {
  return (
    <>
      <span className="xp-bracket tl" aria-hidden="true" />
      <span className="xp-bracket tr" aria-hidden="true" />
      <span className="xp-bracket bl" aria-hidden="true" />
      <span className="xp-bracket br" aria-hidden="true" />
    </>
  );
}

export function Nav() {
  const { soundOn, toggleSound, scrollTo, activeSection } = useExperience();
  const [menuOpen, setMenuOpen] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("xp-menu-open", menuOpen);
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      root.classList.remove("xp-menu-open");
    };
  }, [menuOpen]);

  const go = (id: string) => {
    setMenuOpen(false);
    scrollTo(id);
  };

  return (
    <>
      <header className="xp-nav">
        <div className="xp-nav-row">
          <button
            type="button"
            className="xp-sound"
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Turn sound off" : "Turn sound on"}
            data-sound-state={soundOn ? "on" : "off"}
          >
            <span className="xp-eq" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          </button>

          <div className="xp-nav-pill">
            <a
              className="xp-nav-logo"
              href="#hero"
              onClick={(e) => {
                e.preventDefault();
                go("hero");
              }}
              aria-label="ChaosVoice, back to top"
            >
              <XpMark />
            </a>
            <nav className="xp-nav-links" aria-label="Experience sections">
              {LINKS.map((l) => (
                <a
                  key={l.id}
                  href={`#${l.id}`}
                  className={activeSection === l.id ? "is-active" : ""}
                  aria-current={activeSection === l.id ? "true" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    go(l.id);
                  }}
                >
                  {l.label}
                </a>
              ))}
            </nav>
            <button
              type="button"
              className="xp-nav-menu-btn"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              aria-controls="xp-menu"
            >
              Menu
            </button>
          </div>

          <a className="xp-bracket-btn xp-nav-cta" href={tryHref()}>
            <Brackets />
            <span className="xp-bracket-text">Try it</span>
          </a>
        </div>
        <div className="xp-nav-progress" aria-hidden="true">
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
      </header>

      {menuOpen ? (
        <div className="xp-menu" id="xp-menu" role="dialog" aria-modal="true" aria-label="Menu" data-lenis-prevent>
          <div className="xp-menu-head">
            <span className="xp-menu-brand">
              <XpMark />
              ChaosVoice
            </span>
            <button type="button" className="xp-menu-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
              Close
            </button>
          </div>
          <nav className="xp-menu-links" aria-label="Experience sections">
            {LINKS.map((l, i) => (
              <a
                key={l.id}
                href={`#${l.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(l.id);
                }}
              >
                <span className="xp-menu-num">0{i + 1}</span>
                {l.label}
              </a>
            ))}
          </nav>
          <div className="xp-menu-foot">
            <a className="xp-bracket-btn" href={tryHref()} onClick={() => setMenuOpen(false)}>
              <Brackets />
              <span className="xp-bracket-text">Try the app</span>
            </a>
            <p>Sound is {soundOn ? "on" : "off"}. Toggle it with the equalizer button.</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
