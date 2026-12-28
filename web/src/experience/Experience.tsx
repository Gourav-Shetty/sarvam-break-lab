import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Lenis from "lenis";
import type { ShieldRule } from "../../../runner/shield-core";
import { loadChaos, loadShieldRules, type ChaosPublic } from "../lib/data";
import { LANGUAGES } from "../lib/modes";
import {
  experienceFaq,
  experienceStats,
  selectExperienceBreaks,
  selectExperienceChannels,
  type ExperienceBreak,
} from "../lib/experience-data";
import { ExperienceAudio } from "./audio";
import { ExperienceVideo } from "./video";
import { ExperienceContext, type ExperienceApi } from "./context";
import { ensureGsap, gsap, ScrollTrigger } from "./gsap";
import { Gate } from "./Gate";
import { Nav } from "./Nav";
import { Hero } from "./Hero";
import { About } from "./About";
import { Shield } from "./Shield";
import { Showreel } from "./Showreel";
import { Breaks } from "./Breaks";
import { Faq } from "./Faq";
import { Frames } from "./Frames";
import { Footer } from "./Footer";
import { BreakModal, FilmLightbox } from "./Lightbox";

const SECTION_IDS = ["hero", "intro", "shield", "showreel", "breaks", "faq", "frames"];

function prefersReduced(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function introAlreadySeen(): boolean {
  if (typeof window === "undefined") return false;
  if (prefersReduced()) return true;
  try {
    return sessionStorage.getItem("chaosvoice:intro-seen") === "1";
  } catch {
    return false;
  }
}

function storedSound(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem("chaosvoice:sound") === "on";
  } catch {
    return false;
  }
}

export default function Experience() {
  const [audio] = useState(() => new ExperienceAudio());
  const [reduce] = useState(() => prefersReduced());
  const [introDone, setIntroDone] = useState(() => introAlreadySeen());
  const [gateOpen, setGateOpen] = useState(() => !introAlreadySeen());
  const [soundOn, setSoundOn] = useState(() => (introAlreadySeen() ? storedSound() : false));
  const [chaos, setChaos] = useState<ChaosPublic | null | undefined>(undefined);
  const [rules, setRules] = useState<ShieldRule[] | null>(null);
  const [nowPlaying, setNowPlaying] = useState("");
  const [activeSection, setActiveSection] = useState("hero");
  const [filmOpen, setFilmOpen] = useState(false);
  const [breakItem, setBreakItem] = useState<ExperienceBreak | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const videoRef = useRef<ExperienceVideo | null>(null);

  // Real chaos run data only. `undefined` = loading, `null` = unavailable.
  useEffect(() => {
    let alive = true;
    loadChaos()
      .then((d) => {
        if (alive) setChaos(d);
      })
      .catch(() => {
        if (alive) setChaos(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  // The real shield rule pack for the live console (built-in steps still run if the pack is unavailable).
  useEffect(() => {
    let alive = true;
    loadShieldRules()
      .then((list) => {
        if (alive) setRules(list);
      })
      .catch(() => {
        if (alive) setRules([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const breaks = useMemo(() => selectExperienceBreaks(chaos), [chaos]);
  const channels = useMemo(() => selectExperienceChannels(chaos), [chaos]);
  const stats = useMemo(() => experienceStats(chaos, LANGUAGES.length), [chaos]);
  const faq = useMemo(() => experienceFaq(stats), [stats]);

  // html-level state exists only while the experience is mounted.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("xp-active");
    if (introAlreadySeen()) {
      root.setAttribute("data-xp-lit", "");
      root.setAttribute("data-xp-done", "");
      root.setAttribute("data-xp-pulse-ready", "");
    }
    return () => {
      root.classList.remove("xp-active", "xp-modal-open", "xp-menu-open");
      root.removeAttribute("data-xp-lit");
      root.removeAttribute("data-xp-done");
      root.removeAttribute("data-xp-pulse-ready");
    };
  }, []);

  // Restore a previous sound preference (the AudioContext resumes on the first gesture).
  useEffect(() => {
    if (introAlreadySeen() && storedSound()) audio.setEnabled(true);
  }, [audio]);

  // Lazy video engine for the inline film videos.
  useEffect(() => {
    const engine = new ExperienceVideo();
    videoRef.current = engine;
    return () => {
      engine.destroy();
      videoRef.current = null;
    };
  }, []);

  // Lenis smooth scroll + GSAP ticker, only after the gate opens and never under reduced motion.
  useEffect(() => {
    if (!introDone || reduce) return;
    ensureGsap();
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
    lenisRef.current = lenis;
    const onScroll = () => ScrollTrigger.update();
    lenis.on("scroll", onScroll);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const refresh = () => ScrollTrigger.refresh();
    const t = window.setTimeout(refresh, 300);
    window.addEventListener("load", refresh);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("load", refresh);
      lenis.off("scroll", onScroll);
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [introDone, reduce]);

  // Section heights change when the real breaks arrive; keep ScrollTrigger in sync.
  useEffect(() => {
    if (!introDone || reduce) return;
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 400);
    return () => window.clearTimeout(t);
  }, [chaos, introDone, reduce]);

  // Active section for the nav highlight.
  useEffect(() => {
    if (!introDone || typeof IntersectionObserver === "undefined") return;
    const els = SECTION_IDS.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActiveSection(e.target.id);
        }
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [introDone]);

  useEffect(() => () => audio.destroy(), [audio]);

  const enter = useCallback(
    (withSound: boolean) => {
      const root = document.documentElement;
      root.setAttribute("data-xp-lit", "");
      root.setAttribute("data-xp-done", "");
      root.setAttribute("data-xp-pulse-ready", "");
      try {
        sessionStorage.setItem("chaosvoice:intro-seen", "1");
      } catch {
        /* ignore */
      }
      if (withSound) {
        setSoundOn(true);
        try {
          localStorage.setItem("chaosvoice:sound", "on");
        } catch {
          /* ignore */
        }
        audio.setEnabled(true);
        audio.playRiser();
      } else {
        setSoundOn(false);
        try {
          localStorage.setItem("chaosvoice:sound", "off");
        } catch {
          /* ignore */
        }
        audio.setEnabled(false);
      }
      setIntroDone(true);
    },
    [audio],
  );

  const toggleSound = useCallback(() => {
    const next = !soundOn;
    setSoundOn(next);
    audio.setEnabled(next);
    if (next) audio.playTick(880);
    try {
      localStorage.setItem("chaosvoice:sound", next ? "on" : "off");
    } catch {
      /* ignore */
    }
  }, [audio, soundOn]);

  const playClip = useCallback(
    (url: string, label: string, opts?: { loop?: boolean; volume?: number }) => {
      if (!soundOn) {
        setSoundOn(true);
        try {
          localStorage.setItem("chaosvoice:sound", "on");
        } catch {
          /* ignore */
        }
        audio.setEnabled(true);
      }
      audio.playClip(url, {
        ...opts,
        onEnded: () => setNowPlaying((cur) => (cur === label ? "" : cur)),
      });
      setNowPlaying(label);
    },
    [audio, soundOn],
  );

  const playSequence = useCallback(
    (urls: string[], labels: string[]) => {
      if (!soundOn) {
        setSoundOn(true);
        try {
          localStorage.setItem("chaosvoice:sound", "on");
        } catch {
          /* ignore */
        }
        audio.setEnabled(true);
      }
      audio.playSequence(
        urls,
        (i) => setNowPlaying(labels[i] ?? ""),
        () => setNowPlaying(""),
      );
    },
    [audio, soundOn],
  );

  const stopClip = useCallback(() => {
    audio.stop();
    setNowPlaying("");
  }, [audio]);

  const openFilm = useCallback(() => {
    audio.stop();
    setNowPlaying("");
    lenisRef.current?.stop();
    setFilmOpen(true);
  }, [audio]);

  const closeFilm = useCallback(() => {
    setFilmOpen(false);
    lenisRef.current?.start();
  }, []);

  const openBreak = useCallback(
    (b: ExperienceBreak) => {
      audio.stop();
      setNowPlaying("");
      lenisRef.current?.stop();
      setBreakItem(b);
    },
    [audio],
  );

  const closeBreak = useCallback(() => {
    setBreakItem(null);
    lenisRef.current?.start();
  }, []);

  const scrollTo = useCallback(
    (id: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (lenisRef.current) {
        lenisRef.current.scrollTo(el, { offset: id === "hero" ? 0 : -64, duration: 1.25 });
      } else {
        el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    },
    [reduce],
  );

  const api = useMemo<ExperienceApi>(
    () => ({
      audio,
      soundOn,
      reduce,
      nowPlaying,
      activeSection,
      playClip,
      playSequence,
      stopClip,
      toggleSound,
      openFilm,
      openBreak,
      scrollTo,
    }),
    [
      audio,
      soundOn,
      reduce,
      nowPlaying,
      activeSection,
      playClip,
      playSequence,
      stopClip,
      toggleSound,
      openFilm,
      openBreak,
      scrollTo,
    ],
  );

  return (
    <ExperienceContext.Provider value={api}>
      <div className="xp">
        {gateOpen ? <Gate onEnter={enter} onGone={() => setGateOpen(false)} reduce={reduce} /> : null}
        <div className="xp-page" inert={!introDone ? true : undefined}>
          <a
            className="xp-skip"
            href="#xp-main"
            onClick={(e) => {
              e.preventDefault();
              const main = document.getElementById("xp-main");
              main?.focus?.({ preventScroll: true });
              scrollTo("hero");
            }}
          >
            Skip to content
          </a>
          <Nav />
          <main id="xp-main" tabIndex={-1}>
            <Hero introDone={introDone} />
            <About />
            <Shield channels={channels} rules={rules} />
            <Showreel />
            <Breaks breaks={breaks} loading={chaos === undefined} />
            <Faq items={faq} />
            <Frames />
          </main>
          <Footer />
        </div>
        {filmOpen ? <FilmLightbox onClose={closeFilm} /> : null}
        {breakItem ? <BreakModal item={breakItem} onClose={closeBreak} /> : null}
      </div>
    </ExperienceContext.Provider>
  );
}
