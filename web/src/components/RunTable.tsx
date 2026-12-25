import { useEffect, useRef, useState } from "react";
import type { ChaosNodePublic } from "../lib/data";
import { audioUrl } from "../lib/data";

function resolveAudio(src: string): string {
  return src.startsWith("/") || src.startsWith("http") ? src : audioUrl(src);
}

function formatDuration(sec?: number): string {
  if (sec === undefined || !Number.isFinite(sec) || sec <= 0) return "—";
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function formatLatencySec(ms: number): string {
  return `${(ms / 1000).toFixed(2)} s`;
}

function MiniWaveform({ peaks, progress }: { peaks: number[]; progress: number }) {
  const w = 82;
  const h = 25;
  const mid = h / 2;
  const bars = peaks && peaks.length > 0 ? peaks : [];

  let path = "";
  if (bars.length > 0) {
    const step = w / Math.max(1, bars.length - 1);
    const topPts = bars.map((p, i) => {
      const x = (i * step).toFixed(1);
      const amp = Math.max(0.8, Math.min(1, p) * (mid - 1.5));
      return `${i === 0 ? "M" : "L"} ${x} ${(mid - amp).toFixed(1)}`;
    });
    const botPts = [...bars]
      .reverse()
      .map((p, i) => {
        const idx = bars.length - 1 - i;
        const x = (idx * step).toFixed(1);
        const amp = Math.max(0.8, Math.min(1, p) * (mid - 1.5));
        return `L ${x} ${(mid + amp).toFixed(1)}`;
      });
    path = `${topPts.join(" ")} ${botPts.join(" ")} Z`;
  }

  const headX = Math.max(0.5, Math.min(w - 0.5, progress * w));

  return (
    <svg
      className="mini-wave"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
    >
      <line x1={0} y1={mid} x2={w} y2={mid} stroke="#444" strokeWidth={1} />
      {path && <path d={path} fill="var(--coval-wave, #C8C8C8)" fillOpacity={0.9} />}
      <line
        x1={headX}
        y1={1}
        x2={headX}
        y2={h - 1}
        stroke="var(--coval-playhead, #646464)"
        strokeWidth={1.2}
      />
    </svg>
  );
}

function StatusRing({ pass }: { pass: boolean }) {
  const color = pass ? "var(--coval-pass, #7B9A5F)" : "var(--coval-fail, #A03A00)";
  return (
    <svg width={17} height={17} viewBox="0 0 18 18" aria-label={pass ? "PASS" : "FAIL or WARN"}>
      <circle cx={9} cy={9} r={7.5} fill="none" stroke={color} strokeWidth={1.6} />
      {pass ? (
        <path d="M5.5 9.2l2.3 2.3 4.7-4.8" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M6.5 6.5l5 5M11.5 6.5l-5 5" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      )}
    </svg>
  );
}

export function RunTable({
  nodes,
  selectedId,
  onSelect,
}: {
  nodes: ChaosNodePublic[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => {
      if (a.duration > 0) setProgress(a.currentTime / a.duration);
    };
    const onEnded = () => {
      setPlayingId(null);
      setProgress(0);
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnded);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnded);
    };
  }, []);

  const togglePlay = (node: ChaosNodePublic, e: React.MouseEvent) => {
    e.stopPropagation();
    const src = node.result.audioFile;
    const a = audioRef.current;
    if (!src || !a) return;

    if (playingId === node.id) {
      a.pause();
      setPlayingId(null);
      return;
    }

    const url = resolveAudio(src);
    if (a.getAttribute("src") !== url) {
      a.setAttribute("src", url);
      setProgress(0);
    }
    a.play().catch(() => setPlayingId(null));
    setPlayingId(node.id);
  };

  return (
    <div className="coval-wrap">
      <audio ref={audioRef} preload="none" />
      <table className="coval-table">
        <thead>
          <tr>
            <th className="col-num">#</th>
            <th className="col-status" aria-label="Status" />
            <th className="col-id">ID</th>
            <th className="col-result">Result</th>
            <th className="col-pill">Audio<br />Duration</th>
            <th className="col-pill">Trap</th>
            <th className="col-pill">Score</th>
            <th className="col-pill">Latency</th>
          </tr>
        </thead>
        <tbody>
          {nodes.map((node, idx) => {
            const isPass = node.result.verdict === "PASS";
            const isBreak = node.score >= 35;
            const isPlaying = playingId === node.id;
            const isFast = node.result.latencyMs <= 3000;
            const hasAudio = Boolean(node.result.audioFile);
            const trapShort = node.triage?.category ?? node.trap;

            return (
              <tr
                key={node.id}
                className={`coval-row ${selectedId === node.id ? "selected" : ""}`}
                onClick={() => onSelect(node.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(node.id);
                  }
                }}
                tabIndex={0}
                aria-selected={selectedId === node.id}
              >
                <td className="col-num">{idx + 1}</td>
                <td className="col-status"><StatusRing pass={isPass} /></td>
                <td className="col-id"><code>{node.id}</code></td>
                <td className="col-result">
                  <div className="coval-result-cell">
                    <button
                      type="button"
                      className="coval-play"
                      onClick={(e) => togglePlay(node, e)}
                      disabled={!hasAudio}
                      aria-label={isPlaying ? `Pause ${node.id}` : `Play ${node.id}`}
                    >
                      {isPlaying ? (
                        <svg width={10} height={11} viewBox="0 0 10 12" aria-hidden="true">
                          <rect x={1} y={1} width={3} height={10} rx={0.6} fill="currentColor" />
                          <rect x={6} y={1} width={3} height={10} rx={0.6} fill="currentColor" />
                        </svg>
                      ) : (
                        <svg width={10} height={11} viewBox="0 0 10 12" aria-hidden="true">
                          <path d="M1 1l8 5-8 5V1z" fill="currentColor" />
                        </svg>
                      )}
                    </button>
                    <MiniWaveform peaks={node.peaks} progress={isPlaying ? progress : 0} />
                  </div>
                </td>
                <td className="col-pill">
                  <span className="coval-pill muted">{formatDuration(node.result.metrics?.durationSec)}</span>
                </td>
                <td className="col-pill">
                  <span className="coval-pill muted trap" title={node.trap}>{trapShort}</span>
                </td>
                <td className="col-pill">
                  <span className={`coval-pill ${isBreak ? "fail" : "pass"}`}>{node.score}</span>
                </td>
                <td className="col-pill">
                  <span className={`coval-pill mono ${isFast ? "pass" : "fail"}`}>
                    {formatLatencySec(node.result.latencyMs)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
