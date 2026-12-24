export function Method() {
  return (
    <div className="method">
      <section className="hero">
        <p className="eyebrow">How the lab works</p>
        <h1>Method</h1>
        <p className="lede">
          A stress test is only useful if you can check its work. Every verdict on the Break Board comes from a rule you can
          read below, and every failure links back to the clip and transcript that triggered it.
        </p>
      </section>

      <section className="section">
        <h2>What we test</h2>
        <p>
          A 67-case adversarial suite across six dimensions: the 12 emotion and sound tags, tag mechanics (fade, closing tags,
          invalid tags, markup), 11 languages and scripts, limits and edge inputs (499/500/501 characters, empty text, dates,
          currency, URLs, emoji), voices (whisper-capable vs not, Flash-only voices, mismatched voices) and settings (pace,
          pitch, loudness, sample rate, codecs).
        </p>
      </section>

      <section className="section">
        <h2>Oracle rules</h2>
        <div className="table-wrap">
          <table className="rules-table">
            <thead>
              <tr><th>Rule</th><th>Trigger</th><th>Verdict</th></tr>
            </thead>
            <tbody>
              <tr><td><code>transport</code></td><td>Expected 200 but error, or expected 400 but 200</td><td>FAIL</td></tr>
              <tr><td><code>empty-audio</code></td><td>HTTP 200 with no audio returned</td><td>FAIL</td></tr>
              <tr><td><code>warnings</code></td><td>Non-empty <code>warnings</code> array from the API</td><td>WARN</td></tr>
              <tr><td><code>tag-leak</code></td><td>Saaras transcript contains the tag word (prompts never contain it)</td><td>FAIL</td></tr>
              <tr><td><code>word-drop</code></td><td>Word error rate between tag-stripped input and transcript &gt; 0.25</td><td>FAIL (0.10–0.25 WARN)</td></tr>
              <tr><td><code>language-mismatch</code></td><td>Saaras detected language ≠ requested language on pure-language cases</td><td>FAIL</td></tr>
              <tr><td><code>duration</code></td><td>Audio shorter than 0.3s for non-empty text</td><td>FAIL</td></tr>
              <tr><td><code>clipping</code></td><td>More than 0.1% of samples at full scale</td><td>FAIL</td></tr>
              <tr><td><code>silence</code></td><td>More than 60% of 20ms windows below −40 dBFS</td><td>WARN</td></tr>
              <tr><td><code>latency</code></td><td>TTS call &gt; 30s</td><td>FAIL (&gt; 10s WARN)</td></tr>
              <tr><td><code>tag-effect</code></td><td>Shout RMS &lt; 1.5× whisper RMS, or sad not slower than happy</td><td>WARN (heuristic)</td></tr>
              <tr><td><code>stt-unavailable</code></td><td>Saaras failed or was skipped</td><td>WARN</td></tr>
              <tr><td><code>stt-skipped-long</code></td><td>Clip longer than 29s (Saaras REST limit is 30s)</td><td>WARN</td></tr>
              <tr><td><code>audio-decode</code></td><td>Non-WAV clip could not be decoded for metrics</td><td>WARN</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2>Limitations</h2>
        <ul className="limits-list">
          <li>STT can mishear quiet or whispered speech, so a word-drop verdict is evidence, not proof. Human spot-checks are shown beside automated verdicts.</li>
          <li>Before WER is computed, contractions are expanded (don't → do not) and digits are mapped to number words (3 → three) on both sides.</li>
          <li>WER is skipped for normalisation cases (dates, currency, URLs, emoji, repeated characters), romanised Hindi, Hinglish, Telugu, Punjabi and English with a Devanagari place name, where the transcript is expected to differ from the input text.</li>
          <li>Tag-effect checks are loudness and speaking-rate proxies, not a judgement of emotional quality.</li>
          <li>Latency is the TTS call only. Cached clips keep the latency of their original call.</li>
          <li>Headline pass rate = PASS / total; WARN is reported separately.</li>
        </ul>
      </section>

      <section className="section">
        <h2>Confidentiality</h2>
        <p>
          The early-access model is referred to publicly only as <strong>"Sarvam's latest TTS model"</strong>. Its model ID and
          preview documentation are kept out of this site, the public repository and all exports. Request IDs are kept in the
          private feedback report sent to the Sarvam team.
        </p>
      </section>
    </div>
  );
}
