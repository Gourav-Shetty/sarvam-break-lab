export function Waveform({
  peaks,
  leadingSilenceSec,
  durationSec,
  tone,
}: {
  peaks: number[];
  leadingSilenceSec?: number;
  durationSec?: number;
  tone: "bad" | "good";
}) {
  const bars = peaks && peaks.length > 0 ? peaks : new Array(60).fill(0);
  const leadPct =
    durationSec && leadingSilenceSec && durationSec > 0 ? Math.min(100, (leadingSilenceSec / durationSec) * 100) : 0;

  return (
    <div className={`waveform ${tone}`} aria-hidden="true">
      <div className="waveform-bars">
        {bars.map((p, i) => (
          <span key={i} style={{ height: `${Math.max(4, Math.min(100, p * 100))}%` }} />
        ))}
      </div>
      {leadPct > 0 && (
        <div
          className="waveform-lead"
          style={{ width: `${leadPct}%` }}
          title={`Leading silence ${leadingSilenceSec?.toFixed(2)}s`}
        />
      )}
    </div>
  );
}
