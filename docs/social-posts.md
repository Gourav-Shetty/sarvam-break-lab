# Social posts

Two posts earn the 20 leaderboard points (10 each). Tag **@SarvamAI** and **@SarvamForDevs**, use **#SarvamYearEndHackathon**, and add each post through the "Add a social post" form on the hackathon page.

**Never include:** the model ID, the preview docs URL, screenshots of `.env` or terminal logs. Always say **"Sarvam's latest TTS model"**.

---

## Post 1 — the build (X / LinkedIn)

> I'm building **ChaosVoice** for the Sarvam Year-End Hackathon (Beta Testers track).
>
> Sarvam gave beta testers early access to their latest TTS model. ChaosVoice is an autonomous red-teaming fuzzer plus a sub-millisecond deterministic preflight shield for it:
>
> • 8 seed traps → Sarvam 105B mutates the worst ones over 3 generations → 45 nodes, 27 breaks, max score 80
> • Saaras + ffmpeg judge every clip (WER, tag leaks, stalls, leading-silence tax, clipping)
> • A healer compiles a safe JSON rule and proves the break score drops (4 pre-immunized before/after pairs, e.g. 70 → 10)
> • `shield(text)` runs in <1ms before the TTS REST call — no LLM in the hot path
>
> Live: https://gourav-shetty.github.io/sarvam-break-lab/
> Code: https://github.com/Gourav-Shetty/sarvam-break-lab
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

---

## Post 2 — what broke and how we heal it (X / LinkedIn)

> What breaks Sarvam's latest TTS model? ChaosVoice's fuzzer found it — and compiled the fix.
>
> • SSML `<break>` tags are read aloud ("less than break time equals one s by greater than")
> • Markdown is handled inconsistently: `**bold**` is silent, `_italic_` says "underscore" while still emphasising the word
> • A malformed closed sound tag `[/LAUGH]` produced a hybrid: "Bye" + laugh + "LA" + scoff
> • A tag written in Devanagari `<खुश>` is read as "less than khush, greater than"
> • The fuzzer evolved compound breaks: `<break>` + `<b>` + `<laugh>…</laugh>` + tag overcrowding in one prompt
>
> The shield turns each into a deterministic plain-text rule — no SSML, no runtime LLM, under 1ms. Every rule is checked against a golden set of clean sentences and proven with a before/after TTS + Saaras pass. Four breaks were pre-immunized, e.g. 70 → 10 and 80 → 69.
>
> https://gourav-shetty.github.io/sarvam-break-lab/
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

---

## After posting

1. Add each post link via the "Add a social post" form at https://www.sarvam.ai/year-end-hackathon#update (use the email you registered with on Luma).
2. Send a progress update through the same form ("Send an update") — the project is at **Shipped** once the README, live link and demo video are in.
3. Keep the wording above; do not add the model name or preview link in replies either.
