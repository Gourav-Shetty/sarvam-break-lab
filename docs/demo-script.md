# Demo video script — 75 seconds

**Rules for every frame:** call the model **"Sarvam's latest TTS model"** only. Never show the model ID, the preview docs URL, the `.env` file or the terminal call log. The Break Board and Showcase pages are already scrubbed.

**Setup before recording:** open https://gourav-shetty.github.io/sarvam-break-lab/ in a clean browser window (no other tabs), zoom 100%, and have `out/showcase/last-train-home.mp3` ready to play through the Showcase page.

| Time | Picture | Voiceover / on-screen text |
| --- | --- | --- |
| 0:00–0:08 | Break Board hero, slow scroll from the title to the 45 / 11 / 11 stats. | **VO:** "Sarvam gave beta testers an unreleased TTS model. We didn't just build with it — we tried to break it." |
| 0:08–0:20 | Dimension cards and latency strip. Cursor hovers the 30% Tag mechanics card. | **VO:** "Sixty-seven adversarial cases across tags, tag mechanics, eleven languages, limits, voices and settings. Fifty-four passed, six warned, seven failed." |
| 0:20–0:38 | Scroll to Worst offenders. Open `tag-ssml` (or `tag-markdown`): show the rule fired, the transcript, then press play on the clip. | **VO:** "Every failure has a clip, a transcript and the rule that fired. Here, SSML wasn't stripped — the model read the markup out loud." |
| 0:38–0:50 | Open `tag-devanagari-tag`; play the clip; show the transcript. | **VO:** "A tag written in Devanagari isn't recognised either — tags have to be English. And a 499-character request took over thirty seconds once. Automated verdicts are evidence, not proof: the Lab has a review mode for human spot-checks." |
| 0:50–1:05 | Click **Showcase** in the nav. Press play on "The Last Train Home". Let it run through the first three lines with captions visible. | **VO:** "Then we used the recipes that survived to make something worth listening to: a Hinglish suspense-comedy in twelve lines, two voices, six tags — two takes per line, clean take kept." |
| 1:05–1:15 | Scroll to the Director's Log table. | **VO:** "The Director's Log records what was tried and what was kept. The full feedback report, with request IDs, goes straight to the Sarvam team." |
| 1:15–1:22 | End card: repo URL and live URL. | **On screen:** `github.com/Gourav-Shetty/sarvam-break-lab` · `gourav-shetty.github.io/sarvam-break-lab` · **VO:** "Break Lab. Built for the Sarvam Year-End Hackathon, Beta Testers track." |

## Recording notes

- Record at 1080p, 30 fps; keep the cursor slow and deliberate.
- Do not show the Lab page's terminal or `.env`; the Lab page itself is safe (it never displays the model ID) but is not needed for the demo.
- If a clip is silent in the recording, check the browser tab isn't muted; re-record that segment rather than dubbing over it.
- Export as `demo.mp4` (H.264 + AAC) and upload to YouTube (unlisted) or Drive; put the link in the final submission form and README.
