import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { ShieldRule } from "../../../runner/shield-core";
import { audioUrl } from "../lib/data";
import {
  EXPERIENCE_SERVICES,
  experienceAsset,
  type ExperienceChannel,
  type ExperienceService,
} from "../lib/experience-data";
import { runShield } from "../lib/shield-client";
import { useExperience } from "./context";
import { ensureGsap, gsap } from "./gsap";

const BENCH_RUNS = 5;

export function Shield({ channels, rules }: { channels: ExperienceChannel[]; rules: ShieldRule[] | null }) {
  const { audio, soundOn, reduce, nowPlaying, playClip, stopClip, scrollTo } = useExperience();
  const rootRef = useRef<HTMLElement | null>(null);
  const consoleRef = useRef<HTMLDivElement | null>(null);
  const [activeId, setActiveId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  // Pick the first real channel once the chaos data arrives; never overwrite what the visitor typed.
  useEffect(() => {
    if (channels.length === 0) return;
    if (!channels.some((c) => c.id === selectedId)) {
      setSelectedId(channels[0].id);
      setText(channels[0].raw);
    }
  }, [channels, selectedId]);

  const channel = channels.find((c) => c.id === selectedId) ?? null;
  const edited = channel ? text !== channel.raw : true;

  // Run the real deterministic shield in the browser: one warm-up, then the average of BENCH_RUNS timed runs.
  const { result, ms } = useMemo(() => {
    if (!rules) return { result: null, ms: null };
    if (!text.trim()) {
      return {
        result: { original: text, text: "", chunks: [] as string[], applied: [], elapsedMs: 0 },
        ms: 0,
      };
    }
    try {
      runShield(text, rules);
      const start = performance.now();
      let out = runShield(text, rules);
      for (let i = 1; i < BENCH_RUNS; i++) out = runShield(text, rules);
      const elapsed = (performance.now() - start) / BENCH_RUNS;
      return { result: out, ms: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : null };
    } catch {
      return { result: null, ms: null };
    }
  }, [text, rules]);

  useEffect(() => {
    if (reduce || channels.length === 0) return;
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
  }, [reduce, channels.length]);

  const coarse = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  const selectChannel = (c: ExperienceChannel) => {
    setSelectedId(c.id);
    setText(c.raw);
    setCopied(false);
    stopClip();
    if (typeof window !== "undefined" && window.innerWidth < 768) scrollTo("xp-shield-console");
  };

  const playRaw = () => {
    if (!channel || edited || !channel.clip) return;
    playClip(audioUrl(channel.clip), `${channel.label} · RAW`, { volume: 0.9 });
  };

  const playAfter = () => {
    if (!channel || edited || !channel.afterClip) return;
    playClip(audioUrl(channel.afterClip), `${channel.label} · SHIELDED`, { volume: 0.9 });
  };

  const copy = () => {
    const out = result?.text ?? "";
    if (!out) return;
    try {
      navigator.clipboard
        ?.writeText(out)
        .then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        })
        .catch(() => undefined);
    } catch {
      /* clipboard unavailable */
    }
  };

  // Service rows: hover/focus plays a real clip and opens the yellow marquee band.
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
        <h2 id="xp-shield-title" className="xp-h2">
          Shield<span className="xp-dot">.</span>
        </h2>
        <p className="xp-shield-sub">
          Seven real trap channels. Hover to see the trap. Click one to load it into the live shield, edit the text, and
          watch the rules clean it in your browser.
        </p>
      </div>

      {channels.length === 0 ? (
        <p className="xp-shield-empty" role="status">
          The chaos run data is unavailable right now, so the live shield channels are not shown.
        </p>
      ) : (
        <>
          <div className="xp-cols" role="group" aria-label="Trap channels">
            {channels.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className={`xp-col ${selectedId === c.id ? "is-active" : ""}`}
                onClick={() => selectChannel(c)}
                aria-pressed={selectedId === c.id}
                aria-label={`${c.label}: load into the live shield`}
              >
                <span className="xp-col-media" aria-hidden="true">
                  <img src={experienceAsset(c.still)} alt="" loading="lazy" decoding="async" />
                </span>
                <span className="xp-col-bar" aria-hidden="true" style={{ transitionDelay: `${i * 30}ms` }} />
                <span className="xp-col-label">{c.label}</span>
              </button>
            ))}
          </div>

          <div className="xp-console" id="xp-shield-console" ref={consoleRef}>
            <div className="xp-console-panel">
              <div className="xp-console-head">
                <span className="xp-console-title">
                  <span className="xp-amber-sq" aria-hidden="true" />
                  Live shield // runs in your browser
                </span>
                <span className="xp-console-meta">
                  {rules ? `${rules.length} rules · 0 LLM calls · ${ms != null ? `${ms.toFixed(2)} ms` : "..."}` : "Loading rules..."}
                </span>
              </div>

              <div className="xp-console-chips" role="tablist" aria-label="Trap channels">
                {channels.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedId === c.id}
                    className={`xp-console-chip ${selectedId === c.id ? "is-active" : ""}`}
                    onClick={() => selectChannel(c)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="xp-console-body">
                <div className="xp-console-col">
                  <div className="xp-console-col-head">
                    <span>Raw text</span>
                    <span>{text.length} chars</span>
                  </div>
                  <textarea
                    className="xp-console-input"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setCopied(false);
                    }}
                    spellCheck={false}
                    aria-label="Raw text to shield"
                    placeholder="Paste a bill, a WhatsApp forward or LLM markdown..."
                  />
                  <div className="xp-console-audio">
                    <button
                      type="button"
                      className="xp-console-btn is-primary"
                      onClick={playRaw}
                      disabled={!channel || edited || !channel.clip}
                    >
                      Hear raw
                    </button>
                    <button
                      type="button"
                      className="xp-console-btn"
                      onClick={playAfter}
                      disabled={!channel || edited || !channel.afterClip}
                    >
                      Hear shielded
                    </button>
                    {edited && channel ? (
                      <button
                        type="button"
                        className="xp-console-btn"
                        onClick={() => {
                          setText(channel.raw);
                          setCopied(false);
                        }}
                      >
                        Reset
                      </button>
                    ) : null}
                    {nowPlaying ? (
                      <button type="button" className="xp-console-btn" onClick={stopClip}>
                        Stop
                      </button>
                    ) : null}
                  </div>
                  <p className="xp-console-note">
                    {edited
                      ? "Custom text is shielded live. Audio clips match the channel's original text; press Reset to hear them."
                      : channel?.afterClip
                        ? "Real before and after clips for this channel."
                        : "Real raw clip. This channel has no pre-cached shielded clip; the shielded text is computed live."}
                  </p>
                </div>

                <div className="xp-console-col">
                  <div className="xp-console-col-head">
                    <span>Shielded</span>
                    <span>
                      {result
                        ? `${result.chunks.length} chunk${result.chunks.length === 1 ? "" : "s"} · ${ms != null ? `${ms.toFixed(2)} ms` : "..."}`
                        : "..."}
                    </span>
                  </div>
                  {rules === null ? (
                    <div className="xp-console-output xp-console-wait">Loading the rule pack...</div>
                  ) : result ? (
                    <pre className="xp-console-output">{result.text || " "}</pre>
                  ) : (
                    <div className="xp-console-output xp-console-wait">The shield could not run on this text.</div>
                  )}
                  <div className="xp-console-rules">
                    {result && result.applied.length > 0 ? (
                      result.applied.map((a, i) => (
                        <span className="xp-rule-chip" key={`${a.ruleId}-${i}`}>
                          <b>{a.ruleId}</b>
                          <span>{a.description}</span>
                        </span>
                      ))
                    ) : result ? (
                      <span className="xp-console-none">No rules needed. This text is already clean.</span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="xp-console-foot">
                <span>
                  Measured in this browser: warm-up + average of {BENCH_RUNS} runs of shield(text).
                  {rules && rules.length === 0 ? " Rule pack unavailable; built-in normalization only." : ""}
                </span>
                <button type="button" className="xp-console-btn" onClick={copy} disabled={!result || !result.text}>
                  {copied ? "Copied" : "Copy clean text"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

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
