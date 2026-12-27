export function Method() {
  return (
    <div className="method">
      <section className="hero">
        <p className="eyebrow">How ChaosVoice works</p>
        <h1>Method</h1>
        <p className="lede">
          ChaosVoice breaks the model offline, compiles a deterministic fix, and proves the fix before shipping it. Every
          verdict on the Break Board comes from a rule you can read below, and every failure links back to the clip and
          transcript that triggered it.
        </p>
      </section>

      <section className="section">
        <h2>The loop</h2>
        <div className="stage-grid">
          <article className="stage-card" style={{ ["--stage-color" as string]: "var(--stage-chaos)" }}>
            <p className="stage-eyebrow">Fuzzing</p>
            <h2 className="stage-name">ChaosLoop</h2>
            <p className="stage-desc">
              Evolves seed traps — including markup leakage, tag overcrowding and Sound-Alike &amp; Disambiguation pairs —
              with Sarvam 105B and deterministic mutation converters.
            </p>
            <p className="stage-caption">Fig. 1 · Attack Tree</p>
          </article>
          <article className="stage-card" style={{ ["--stage-color" as string]: "var(--stage-heal)" }}>
            <p className="stage-eyebrow">Immunizing</p>
            <h2 className="stage-name">HealSwarm</h2>
            <p className="stage-desc">
              Compiles safe JSON rules and proves each fix drops the break score on a fresh TTS + Saaras pass before writing it.
            </p>
            <p className="stage-caption">Fig. 2 · Before/after</p>
          </article>
          <article className="stage-card" style={{ ["--stage-color" as string]: "var(--stage-shield)" }}>
            <p className="stage-eyebrow">Shielding</p>
            <h2 className="stage-name">ShieldTrace</h2>
            <p className="stage-desc">
              Applies compiled deterministic rules in under a millisecond with tag-balanced ≤500-char chunking before synthesis.
            </p>
            <p className="stage-caption">Fig. 3 · Preflight shield</p>
          </article>
        </div>
        <ol className="limits-list">
          <li><strong>Seeds:</strong> 9 trap prompts (markup leakage, tag abuse, tag overcrowding, code-switch + currency, limits, phonetic collisions, Sound-Alike &amp; Disambiguation).</li>
          <li><strong>Mutator:</strong> Sarvam 105B turns the worst prompts into harder children over 3 generations (gen 1 expands all seeds; gens 2–3 expand the top 3), supplemented by deterministic PyRIT-style mutation converters.</li>
          <li><strong>Judge:</strong> Saaras STT + ffmpeg audio metrics produce a 0–100 break score (verdict, WER, tag leak, warnings, latency, leading-silence tax, stalls, clipping, duration drift).</li>
          <li><strong>Healer:</strong> 105B proposes one safe JSON rule; it must pass the golden set, must-change, valid-tag preservation, and a before/after TTS + Saaras proof that the break score dropped.</li>
          <li><strong>Shield:</strong> the compiled rules run deterministically in under a millisecond before text hits the TTS REST API — no LLM in the hot path.</li>
        </ol>
      </section>

      <section className="section">
        <h2>The ecosystem pass</h2>
        <ul className="limits-list">
          <li><strong>Mayura:</strong> translates one trap into 10 Indian languages; the shield cleans it, the model speaks it, Saaras transcribes it back.</li>
          <li><strong>Prism:</strong> classifies every chaos node's severity and trap category in one decisions call.</li>
          <li><strong>Bulbul v4 Flash:</strong> the public baseline runs the same 67-case suite for comparison.</li>
          <li><strong>Document AI Parse:</strong> reads a narration-brief PDF into text blocks; the shield preflights the result before TTS.</li>
          <li><strong>Dictate:</strong> compared with Saaras on the same clips; the local Lab adds a mic recorder that calls both live.</li>
          <li><strong>Content Studio Dubbing:</strong> dubs the 29-second demo intro into Hindi and Tamil in one job, with audio and SRT back.</li>
          <li><strong>Token Factory:</strong> a second model family (DeepSeek V4.1 Flash) reviews the healer's fixes and returns a release-readiness verdict.</li>
        </ul>
      </section>

      <section className="section">
        <h2>Shield rules</h2>
        <div className="table-wrap">
          <table className="rules-table">
            <thead>
              <tr><th>Rule type</th><th>What it does</th><th>Example</th></tr>
            </thead>
            <tbody>
              <tr><td><code>regex_replace</code></td><td>Strips or rewrites leaked markup</td><td><code>&lt;break time="1s"/&gt;</code> → <code>... </code></td></tr>
              <tr><td><code>verbalize_inr</code></td><td>Reads ₹ / Rs. amounts in Indian numbering</td><td><code>₹1,50,000/-</code> → <code>one lakh fifty thousand rupees</code></td></tr>
              <tr><td><code>phonetic_map</code></td><td>Plain-text respelling or tag mapping</td><td><code>SQL</code> → <code>sequel</code>; <code>&lt;खुश&gt;</code> → <code>&lt;happy&gt;</code></td></tr>
              <tr><td><code>strip_stray_angles</code></td><td>Removes stray &lt; &gt; while keeping the 12 valid tags</td><td><code>Hello &lt; world</code> → <code>Hello world</code></td></tr>
            </tbody>
          </table>
        </div>
        <p className="muted">
          Baseline rules live in <code>data/shield-rules.json</code>; auto-compiled rules live in{" "}
          <code>data/shield-auto-rules.json</code>. Before the rules run, four built-in normalization steps decode HTML
          entities, strip zero-width/bidi/control characters, remove Markdown code fences and inline backticks, and keep
          Markdown link text without the URL. The healer checks must-change against auto rules only, so baseline rules
          never starve it. After every rule, <code>shield()</code> chunks the text to ≤500 characters at sentence boundaries
          and closes/reopens any open emotion tag across the split.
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
        <h2>Use it in your pipeline <span className="count">OpenAI-compatible proxy · local server</span></h2>
        <p>
          When the local server is running (<code>npm run dev</code>), <code>POST http://localhost:8787/v1/audio/speech</code>{" "}
          runs <code>shield(input)</code> before synthesis, chunks long text to ≤ 500 characters with open tags closed and
          reopened across splits, and returns <code>x-chaosvoice-rules-applied</code>, <code>x-chaosvoice-shield-ms</code> and{" "}
          <code>x-chaosvoice-chunks</code> on every response. Any OpenAI-style client can point at it with the model alias{" "}
          <code>sarvam-tts</code>.
        </p>
        <pre className="rule-json">{`curl -X POST http://localhost:8787/v1/audio/speech \\
  -H "Content-Type: application/json" \\
  -d '{"model":"sarvam-tts","input":"<break time=\\"1s\\"/>**Listen** to ₹1,50,000","voice":"alloy","response_format":"mp3"}' \\
  --output healed.mp3`}</pre>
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
        <p className="muted">
          Scope: ChaosVoice is a pre-synthesis input shield and adversarial suite — not a production call monitor, a
          human-preference arena or a deepfake detector. The comparison with ~100 tools in the space, and the limits it
          does not cover, is in{" "}
          <a
            href="https://github.com/Gourav-Shetty/sarvam-break-lab/blob/main/docs/landscape.md"
            target="_blank"
            rel="noreferrer"
          >
            docs/landscape.md ↗
          </a>
          .
        </p>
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
