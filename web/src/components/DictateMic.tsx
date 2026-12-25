import { useEffect, useRef, useState } from "react";

interface DictateResponse {
  saaras: string;
  dictateTranscript: string;
  dictateText: string;
  languageCode?: string | null;
  corrections?: { heard: string; wrote: string; source: string }[];
  degraded?: string | null;
  changed: boolean;
  change?: string;
  error?: string;
}

const LANGUAGES = [
  { code: "", label: "Auto-detect" },
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "Hindi" },
  { code: "bn-IN", label: "Bengali" },
  { code: "ta-IN", label: "Tamil" },
  { code: "te-IN", label: "Telugu" },
  { code: "gu-IN", label: "Gujarati" },
  { code: "kn-IN", label: "Kannada" },
  { code: "ml-IN", label: "Malayalam" },
  { code: "mr-IN", label: "Marathi" },
  { code: "pa-IN", label: "Punjabi" },
  { code: "or-IN", label: "Odia" },
];

const MODES = [
  { value: "transcribe", label: "transcribe" },
  { value: "codemix", label: "codemix" },
  { value: "translit", label: "translit" },
];

const MAX_SECONDS = 25;

export function DictateMic() {
  const [supported, setSupported] = useState(true);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DictateResponse | null>(null);
  const [language, setLanguage] = useState("en-IN");
  const [mode, setMode] = useState("transcribe");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") setSupported(false);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stop = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setRecording(false);
  };

  const start = async () => {
    setError(null);
    setResult(null);
    setBlob(null);
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    setBlobUrl(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const type = rec.mimeType || "audio/webm";
        const b = new Blob(chunksRef.current, { type });
        setBlob(b);
        setBlobUrl(URL.createObjectURL(b));
      };
      rec.start();
      setRecording(true);
      setElapsed(0);
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt) / 1000);
        setElapsed(sec);
        if (sec >= MAX_SECONDS) stop();
      }, 250);
    } catch (e: unknown) {
      setError(`Microphone unavailable: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const send = async () => {
    if (!blob) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const qs = new URLSearchParams();
      if (language) qs.set("language_code", language);
      if (mode) qs.set("mode", mode);
      const res = await fetch(`/api/dictate?${qs.toString()}`, {
        method: "POST",
        headers: { "Content-Type": blob.type || "audio/webm" },
        body: blob,
      });
      const json = (await res.json()) as DictateResponse;
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setResult(json);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section">
      <h2>Dictate mic <span className="count">Saaras vs Dictate · local only</span></h2>
      <p className="muted">
        Record up to {MAX_SECONDS} seconds, then hear what Saaras heard and what Dictate wrote. The audio goes to your local
        server and the Sarvam API; nothing is stored.
      </p>
      {!supported ? (
        <p className="muted">This browser does not support microphone recording.</p>
      ) : (
        <div className="mic-panel">
          <div className="mic-controls">
            {!recording ? (
              <button className="btn primary" onClick={start} disabled={busy}>Record</button>
            ) : (
              <button className="btn reject" onClick={stop}>Stop · {elapsed}s</button>
            )}
            <label className="mic-field">
              Language
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
            <label className="mic-field">
              Mode
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </label>
            {blob && !recording && (
              <button className="btn confirm" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send to Saaras + Dictate"}</button>
            )}
          </div>
          {blobUrl && <audio controls src={blobUrl} />}
          {error && <p className="error-text">{error}</p>}
          {result && (
            <div className="mic-result">
              <div className="mic-result-head">
                <span className="badge">Saaras · raw</span>
                {result.change && <span className="chip warn">{result.change}</span>}
                {result.languageCode && <span className="badge">{result.languageCode}</span>}
                {result.degraded && <span className="chip fail">degraded: {result.degraded}</span>}
              </div>
              <div className="eco-dictate-cols">
                <div>
                  <p className="label">Saaras · raw</p>
                  <p className="eco-dictate-text">{result.saaras || "(empty)"}</p>
                </div>
                <div>
                  <p className="label">Dictate · finished</p>
                  <p className="eco-dictate-text">{result.dictateText || "(empty)"}</p>
                </div>
              </div>
              {result.corrections && result.corrections.length > 0 && (
                <ul className="applied-list">
                  {result.corrections.map((c, i) => <li key={i}><code>{c.heard}</code> → <code>{c.wrote}</code> ({c.source})</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
