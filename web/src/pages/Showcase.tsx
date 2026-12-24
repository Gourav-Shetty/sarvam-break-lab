import { useEffect, useState } from "react";
import type { ShowcasePublic } from "../lib/data";
import { audioUrl, loadShowcase } from "../lib/data";

function mmss(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function Showcase() {
  const [data, setData] = useState<ShowcasePublic | null | undefined>(undefined);

  useEffect(() => {
    loadShowcase().then(setData).catch(() => setData(null));
  }, []);

  if (data === undefined) return <section className="panel"><p className="muted">Loading the showcase…</p></section>;
  if (data === null) {
    return (
      <section className="panel">
        <h2>Showcase not built yet</h2>
        <p className="muted">Run <code>npm run showcase</code> to generate the audio drama, then <code>npm run export:site</code>.</p>
      </section>
    );
  }

  const cast = [...new Set(data.lines.map((l) => l.line.speaker))];
  const tags = [...new Set(data.lines.flatMap((l) => l.line.tags))];

  return (
    <div className="showcase">
      <section className="hero">
        <p className="eyebrow">Showcase Studio · built from lab-validated recipes</p>
        <h1>{data.title}</h1>
        <p className="lede">
          A Hinglish suspense-comedy in twelve lines, performed by Sarvam's latest TTS model with two voices and six emotion and
          sound tags. Every line was generated in two takes; the clean take was kept.
        </p>
      </section>

      <section className="showcase-player">
        <audio controls preload="metadata" src={audioUrl(data.audioFile)} />
        <div className="showcase-meta">
          <span><span className="label">Duration</span> {mmss(data.durationSec)}</span>
          <span><span className="label">Cast</span> {cast.join(" · ")}</span>
          <span><span className="label">Tags</span> {tags.join(" ")}</span>
        </div>
      </section>

      <section className="section">
        <h2>Captions</h2>
        <ol className="captions">
          {data.captions.map((c) => (
            <li key={c.index} className="caption">
              <span className="caption-time">{mmss(c.start)} – {mmss(c.end)}</span>
              <span className="caption-speaker">{c.speaker}</span>
              <span className="caption-text">{c.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="section">
        <h2>Director's Log <span className="count">redacted for public view</span></h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Line</th><th>Speaker</th><th>Takes</th><th>Chosen</th><th>Reason</th></tr>
            </thead>
            <tbody>
              {data.lines.map((l) => (
                <tr key={l.line.id}>
                  <td><code>{l.line.id}</code></td>
                  <td>{l.line.speaker}</td>
                  <td>{l.takes.length}</td>
                  <td>take {l.chosenTake + 1}</td>
                  <td>{l.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
