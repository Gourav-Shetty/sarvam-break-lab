# ChaosVoice demo video script — 2 minutes

**Rules for every frame:** call the model **"Sarvam's latest TTS model"** only. Never show the model ID, the preview docs URL, the `.env` file or the terminal call log.

**Setup before recording:** open https://gourav-shetty.github.io/sarvam-break-lab/ in a clean browser window (zoom 100%). Have the local server running (`npm run dev`) only if you want to click **Immunize live**; otherwise use the pre-cached immunized nodes.

| Time | Picture | Voiceover / on-screen text |
| --- | --- | --- |
| 0:00–0:20 | Chaos home. Click the worst red node; press play on the unshielded clip. | **VO:** "Sarvam gave beta testers an unreleased TTS model. We built ChaosVoice to break it — and then heal it. Here's the model reading an SSML `<break>` tag out loud." |
| 0:20–0:50 | Scroll the Attack Tree: Seeds → Gen 1 → Gen 2 → Gen 3. Hover the score badges. | **VO:** "It starts with eight trap prompts. Sarvam 105B mutates the worst ones into harder children over three generations, and a judge built on Saaras and ffmpeg scores every clip from zero to a hundred. Forty-four nodes, thirty breaks, max score seventy — found automatically." |
| 0:50–1:30 | Select the top break node. Click **⚡ Immunize** (pre-cached or live). Show the rule JSON, the elapsed milliseconds, the before/after scores, the dual waveform, and play the healed clip. | **VO:** "When a node breaks, the healer asks 105B for one safe JSON rule. It has to leave a golden set of clean sentences untouched, keep the twelve valid tags, and prove the break score drops on a fresh TTS and Saaras pass. Then it's compiled into the shield — under a millisecond, no LLM in the hot path." |
| 1:30–1:50 | Scroll to **Shield Playground**. Type or paste `<break time="1s"/>**Listen** to ₹1,50,000 on SQL.` — show the shielded text, chunks, applied rules, and the millisecond counter. | **VO:** "The shield runs in your browser, with zero backend. SSML becomes a pause, Markdown is stripped, rupees are read in lakhs, and anything over five hundred characters is chunked with tags kept balanced." |
| 1:50–2:00 | End card: repo URL, live URL, "ChaosVoice — break it, then heal it." | **On screen:** `github.com/Gourav-Shetty/sarvam-break-lab` · `gourav-shetty.github.io/sarvam-break-lab` · **VO:** "ChaosVoice. Built for the Sarvam Year-End Hackathon, Beta Testers track." |

## Optional Ecosystem addendum (15 s, after 1:50)

| Time | Picture | Voiceover / on-screen text |
| --- | --- | --- |
| 0:00–0:05 | Open `#/ecosystem`. Scroll past the product chips. | **VO:** "And it doesn't stop at TTS. One trap, every product." |
| 0:05–0:10 | Document AI preflight: hazards, before/after audio, raw vs shielded text. | **VO:** "Document AI parses a PDF; the shield strips the HTML table, reads rupees in lakhs, and cuts the audio in half." |
| 0:10–0:15 | Dictate differential + dubbing cards + critic verdict. | **VO:** "Dictate finishes what Saaras hears, Content Studio dubs the intro into Hindi and Tamil, and a Token Factory critic reviews the fixes." |

## Recording notes

- Record at 1080p, 30 fps; keep the cursor slow and deliberate.
- The Attack Tree and immunized examples are pre-cached, so the static site never waits on REST TTS.
- If you click **Immunize live**, the local server (`npm run dev`) must be running; otherwise show the pre-cached immunized node.
- Export as `demo.mp4` (H.264 + AAC), upload unlisted, and put the link in the final submission form and README.
