import { useEffect, useRef, useState } from "react";
import type { ChaosNodePublic, ImmunizedPublic } from "../lib/data";
import { audioUrl } from "../lib/data";
import { formatMs, verdictClass } from "../lib/format";
import { Waveform } from "./Waveform";

type DrawerTab = "overview" | "transcript" | "metrics" | "traces";

function resolveAudio(src: string): string {
  return src.startsWith("/") || src.startsWith("http") ? src : audioUrl(src);
}

function fmtClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface RegionSpan {
  kind: "lead" | "stall" | "speech";
  label: string;
  leftPct: number;
  widthPct: number;
  color: string;
}

function computeRegions(node: ChaosNodePublic): RegionSpan[] {
  const m = node.result.metrics;
  const dur = m?.durationSec ?? 0;
  if (!m || dur <= 0) {
    return [{ kind: "speech", label: "Speech", leftPct: 0, widthPct: 100, color: "var(--region-speech, #A483F8)" }];
  }
  const regions: RegionSpan[] = [];
  const lead = Math.max(0, Math.min(dur, m.leadingSilenceSec ?? 0));
  const leadPct = (lead / dur) * 100;
  if (leadPct > 0.5) {
    regions.push({
      kind: "lead",
      label: `Leading silence (${lead.toFixed(2)}s)`,
      leftPct: 0,
      widthPct: leadPct,
      color: "var(--region-lead, #FDB67C)",
    });
  }

  const stall = m.maxStallSec > 0 ? Math.min(dur - lead, m.maxStallSec) : 0;
  const stallPct = (stall / dur) * 100;
  if (stallPct > 0.5) {
    regions.push({
      kind: "stall",
      label: `Stall / glitch (${stall.toFixed(2)}s)`,
      leftPct: leadPct,
      widthPct: stallPct,
      color: "var(--region-stall, #ff6b5e)",
    });
  }

  const speechStart = Math.min(100, leadPct + stallPct);
  const speechWidth = Math.max(0, 100 - speechStart);
  if (speechWidth > 0.5) {
    regions.push({
      kind: "speech",
      label: `Speech (${Math.max(0, dur - lead - stall).toFixed(2)}s)`,
      leftPct: speechStart,
      widthPct: speechWidth,
      color: "var(--region-speech, #A483F8)",
    });
  }
  return regions;
}

const SPEEDS = [1, 1.25, 1.5, 2] as const;

export function NodeDrawer({
  node,
  immunized,
  onClose,
}: {
  node: ChaosNodePublic | null;
  immunized?: ImmunizedPublic | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<DrawerTab>("overview");
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setTab("overview");
    setPlaying(false);
    setCurrentTime(0);
    setDuration(node?.result.metrics?.durationSec ?? 0);
  }, [node?.id]);

  useEffect(() => {
    if (!node) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [node, onClose]);

  useEffect(() => {
    const a = audioRef.current;
    if (a) a.playbackRate = SPEEDS[speedIdx];
  }, [speedIdx, node?.id]);

  if (!node) return null;

  const speed = SPEEDS[speedIdx];
  const regions = computeRegions(node);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const audioSrc = node.result.audioFile ? resolveAudio(node.result.audioFile) : undefined;
  const m = node.result.metrics;

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a || !audioSrc) return;
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      a.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    if (!a || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    a.currentTime = ratio * duration;
    setCurrentTime(a.currentTime);
  };

  const tabs: { id: DrawerTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "transcript", label: "Transcript" },
    { id: "metrics", label: "Metrics" },
    { id: "traces", label: "Traces" },
  ];

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="node-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`Details for ${node.id}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="drawer-top">
          <div className="drawer-id-row">
            <span className={`chip ${verdictClass(node.result.verdict)}`}>{node.result.verdict}</span>
            <code>{node.id}</code>
            <span className="drawer-gen">{node.generation === 0 ? "Seed" : `Gen ${node.generation}`}</span>
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close drawer">
            ✕
          </button>
        </header>

        <div className="drawer-audio-header">
          {audioSrc && (
            <audio
              ref={audioRef}
              src={audioSrc}
              preload="metadata"
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => {
                if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
              }}
              onEnded={() => {
                setPlaying(false);
                setCurrentTime(0);
              }}
            />
          )}
          <div className="drawer-transport">
            <button
              type="button"
              className="drawer-play-btn"
              onClick={togglePlay}
              disabled={!audioSrc}
              aria-label={playing ? "Pause clip" : "Play clip"}
            >
              {playing ? "❚❚" : "▶"}
            </button>
            <span className="drawer-time">
              {fmtClock(currentTime)} / {fmtClock(duration)}
            </span>
            <button
              type="button"
              className="drawer-speed"
              onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
              aria-label={`Playback speed ${speed}x`}
            >
              Speed: {speed}x
            </button>
          </div>

          <div className="drawer-track-wrap">
            <div className="drawer-track-meta">
              <span className="drawer-speaker-avatar" aria-hidden="true">
                {node.speaker.slice(0, 1).toUpperCase() || "S"}
              </span>
              <span className="drawer-speaker-name">{node.speaker || "Sarvam TTS"}</span>
            </div>
            <div className="drawer-track" onClick={handleScrub} title="Click to seek">
              <Waveform
                peaks={node.peaks}
                leadingSilenceSec={m?.leadingSilenceSec}
                durationSec={m?.durationSec}
                tone={node.score >= 35 ? "bad" : "good"}
              />
              <div className="region-overlay" aria-hidden="true">
                {regions.map((r) => (
                  <span
                    key={r.kind}
                    className={`region-span ${r.kind}`}
                    style={{ left: `${r.leftPct}%`, width: `${r.widthPct}%`, background: r.color }}
                    title={r.label}
                  />
                ))}
              </div>
              <span className="drawer-playhead" style={{ left: `${progressPct}%` }} aria-hidden="true" />
            </div>
          </div>

          <div className="region-legend">
            <span><i style={{ background: "var(--region-lead, #FDB67C)" }} />Leading silence</span>
            <span><i style={{ background: "var(--region-stall, #ff6b5e)" }} />Glitch / stall</span>
            <span><i style={{ background: "var(--region-speech, #A483F8)" }} />Speech</span>
          </div>
        </div>

        <nav className="drawer-tabs" role="tablist" aria-label="Node detail tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`drawer-tab ${tab === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="drawer-body" role="tabpanel">
          {tab === "overview" && (
            <div className="drawer-section">
              <h3 className="drawer-title">{node.trap}</h3>
              <p className="drawer-prompt">{node.text}</p>
              <div className="drawer-chips">
                <span className="drawer-chip">Speaker: {node.speaker}</span>
                <span className="drawer-chip">Lang: {node.language_code}</span>
                <span className="drawer-chip">Verdict: {node.result.verdict}</span>
                <span className="drawer-chip">Score: {node.score}</span>
                <span className="drawer-chip">Latency: {formatMs(node.result.latencyMs)}</span>
                <span className="drawer-chip">Generation: {node.generation}</span>
              </div>
              {immunized && (
                <div className="drawer-note">
                  <strong>{immunized.rule ? `Immunized (${immunized.rule.id})` : "Covered by baseline shield"}</strong>
                  <span>
                    {immunized.before.score} → {immunized.after.score} · {immunized.elapsedMs.toFixed(2)} ms
                  </span>
                </div>
              )}
            </div>
          )}

          {tab === "transcript" && (
            <div className="drawer-section">
              <span className="label">Saaras transcript</span>
              <pre className="drawer-mono-block">{node.result.transcript || "(no transcript available)"}</pre>
              <span className="label">Findings ({node.result.findings.length})</span>
              {node.result.findings.length === 0 ? (
                <p className="muted">No automated findings triggered.</p>
              ) : (
                <ul className="findings">
                  {node.result.findings.map((f, i) => (
                    <li key={i}>
                      <code>{f.rule}</code> ({f.severity}) {f.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === "metrics" && (
            <div className="drawer-section">
              <div className="drawer-metric-grid">
                <div className="drawer-metric">
                  <span className="label">durationSec</span>
                  <strong>{m ? `${m.durationSec.toFixed(2)} s` : "—"}</strong>
                </div>
                <div className="drawer-metric">
                  <span className="label">leadingSilenceSec</span>
                  <strong>{m ? `${m.leadingSilenceSec.toFixed(2)} s` : "—"}</strong>
                </div>
                <div className="drawer-metric">
                  <span className="label">maxStallSec</span>
                  <strong>{m ? `${m.maxStallSec.toFixed(2)} s` : "—"}</strong>
                </div>
                <div className="drawer-metric">
                  <span className="label">stallCount</span>
                  <strong>{m ? String(m.stallCount) : "—"}</strong>
                </div>
                <div className="drawer-metric">
                  <span className="label">clippingRatio</span>
                  <strong>{m ? `${(m.clippingRatio * 100).toFixed(4)}%` : "—"}</strong>
                </div>
                <div className="drawer-metric">
                  <span className="label">silenceRatio</span>
                  <strong>{m ? `${(m.silenceRatio * 100).toFixed(1)}%` : "—"}</strong>
                </div>
                <div className="drawer-metric">
                  <span className="label">wer</span>
                  <strong>{node.result.wer !== undefined ? node.result.wer.toFixed(2) : "—"}</strong>
                </div>
                <div className="drawer-metric">
                  <span className="label">latencyMs</span>
                  <strong>{formatMs(node.result.latencyMs)}</strong>
                </div>
              </div>
            </div>
          )}

          {tab === "traces" && (
            <div className="drawer-section">
              <span className="label">Prism triage</span>
              {node.triage ? (
                <div className="drawer-chips">
                  <span className="drawer-chip">Severity: {node.triage.severityLabel} ({node.triage.severity}/4)</span>
                  <span className="drawer-chip">Category: {node.triage.category}</span>
                  {node.triage.confidence !== undefined && (
                    <span className="drawer-chip">Confidence: {(node.triage.confidence * 100).toFixed(1)}%</span>
                  )}
                </div>
              ) : (
                <p className="muted">No triage metadata recorded.</p>
              )}

              <span className="label">Findings ({node.result.findings.length})</span>
              {node.result.findings.length === 0 ? (
                <p className="muted">No findings recorded.</p>
              ) : (
                <ul className="findings">
                  {node.result.findings.map((f, i) => (
                    <li key={i}>
                      <code>{f.rule}</code> <span className="muted">[{f.severity}]</span> — {f.message}
                    </li>
                  ))}
                </ul>
              )}

              <span className="label">Applied shield rules</span>
              {immunized && immunized.applied.length > 0 ? (
                <ul className="applied-list">
                  {immunized.applied.map((a, i) => (
                    <li key={i}>
                      <code>{a.ruleId}</code> {a.description}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No shield rules recorded for this node yet.</p>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
