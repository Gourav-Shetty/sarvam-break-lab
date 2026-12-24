# Social posts

Two posts earn the 20 leaderboard points (10 each). Tag **@SarvamAI** and **@SarvamForDevs**, use **#SarvamYearEndHackathon**, and add each post through the "Add a social post" form on the hackathon page.

**Never include:** the model ID, the preview docs URL, screenshots of `.env` or terminal logs. Always say **"Sarvam's latest TTS model"**.

---

## Post 1 — the build (X / LinkedIn)

> I'm building **Sarvam Break Lab** for the Sarvam Year-End Hackathon (Beta Testers track).
>
> Sarvam gave beta testers early access to their latest TTS model. Instead of only building an app with it, I built a 67-case adversarial suite to find where it breaks: 12 emotion and sound tags, tag mechanics, 11 languages, limits, voices and settings.
>
> Every failure gets a clip, a transcript and the rule that fired — published on a public Break Board. Plus a Showcase Studio that turns the recipes that survived into a 54-second Hinglish audio drama.
>
> Live: https://gourav-shetty.github.io/sarvam-break-lab/
> Code: https://github.com/Gourav-Shetty/sarvam-break-lab
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

---

## Post 2 — what broke (X / LinkedIn)

> What breaks Sarvam's latest TTS model? I ran 67 adversarial cases. 54 passed, 6 warned, 7 failed.
>
> The interesting ones:
> • SSML, Markdown, a closed sound tag and a Devanagari tag are all read aloud — only the 12 documented English tags are safe.
> • A 499-character request took 30.6s once — p95 is 7.2s.
> • Punctuation-only text returns 400.
> • Settings were rock solid: pace, pitch, loudness, sample rate and codecs all passed 11/11.
> • Tag adherence: 11 of 12 tags passed; the only warning was a speaking-rate heuristic on <sad>.
>
> Full evidence, clips and transcripts on the Break Board — and the detailed report goes to the Sarvam team.
>
> https://gourav-shetty.github.io/sarvam-break-lab/
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

---

## After posting

1. Add each post link via the "Add a social post" form at https://www.sarvam.ai/year-end-hackathon#update (use the email you registered with on Luma).
2. Send a progress update through the same form ("Send an update") — the project is at **Shipped** once the README, live link and demo video are in.
3. Keep the wording above; do not add the model name or preview link in replies either.
