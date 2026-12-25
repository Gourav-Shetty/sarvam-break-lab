# Social posts

Sharing earns **4 points per post**, up to **5 posts/day** (up to 100 over 5 days). Tag **@SarvamAI** and **@SarvamForDevs**, use **#SarvamYearEndHackathon**, and add each post through the "Add a social post" form on the hackathon page.

**Never include:** the model ID, the preview docs URL, screenshots of `.env` or terminal logs. Always say **"Sarvam's latest TTS model"**.

---

## Post 1 — the build (X / LinkedIn)

> I'm building **ChaosVoice** for the Sarvam Year-End Hackathon (Beta Testers track).
>
> Sarvam gave beta testers early access to their latest TTS model. ChaosVoice is an autonomous red-teaming fuzzer plus a sub-millisecond deterministic preflight shield for it:
>
> • 8 seed traps → Sarvam 105B mutates the worst ones over 3 generations → 44 nodes, 30 breaks, max score 70
> • Saaras + ffmpeg judge every clip (WER, tag leaks, stalls, leading-silence tax, clipping)
> • A healer compiles a safe JSON rule and proves the break score drops (4 pre-immunized before/after pairs, 70 → 20–30)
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
> The shield turns each into a deterministic plain-text rule — no SSML, no runtime LLM, under 1ms. Every rule is checked against a golden set of clean sentences and proven with a before/after TTS + Saaras pass. Four breaks were pre-immunized, e.g. 70 → 20 and 70 → 30.
>
> https://gourav-shetty.github.io/sarvam-break-lab/
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

---

## Dec 26 — Ecosystem pass (5 posts)

### Post 3 — one trap, every product

> ChaosVoice now runs one trap through the whole Sarvam stack — not just TTS.
>
> New **Ecosystem** tab:
> • Mayura → 10 Indian languages, shielded, spoken, transcribed back (10/10)
> • Prism triage on all 44 nodes (severity + trap category)
> • Bulbul v4 Flash baseline: 38 PASS / 6 WARN / 23 FAIL vs 54 / 6 / 7 for the early-access model
> • Document AI PDF preflight
> • Dictate vs Saaras differential
> • Content Studio dubbing (Hindi + Tamil)
> • Token Factory critic
>
> https://gourav-shetty.github.io/sarvam-break-lab/#/ecosystem
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

### Post 4 — Document AI preflight

> Narration brief → Document AI Parse → shield → TTS.
>
> Document AI returned the PDF's table as HTML. Sent raw, the page had 21 HTML tags, 5 rupee amounts, a URL and an emoji. The shield stripped them, read ₹1,50,000 as "one lakh fifty thousand rupees", and chunked the page under 500 characters.
>
> Same paragraph: 28.0s of audio before, 13.8s after.
>
> https://gourav-shetty.github.io/sarvam-break-lab/#/ecosystem
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

### Post 5 — Dictate vs Saaras

> Saaras writes what it heard. Dictate writes what the person meant.
>
> Same five clips through both:
> • "The total is 100000 rupees" → "The total is 1 lakh rupees"
> • "Ah, ah, no." → "No."
> • Hinglish: Saaras wrote every word in Devanagari; Dictate kept "order confirm" and "delivery" in Latin script
> • SSML `<break>` is read aloud by both — the break is real
>
> The local Lab has a mic recorder that calls both side by side.
>
> https://gourav-shetty.github.io/sarvam-break-lab/#/ecosystem
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

### Post 6 — Content Studio dubbing

> The 29-second intro of the ChaosVoice demo film, dubbed into Hindi and Tamil by the Content Studio Dubbing API.
>
> One job, voice cloning on, audio + SRT back for both languages. The Hindi SRT: "सर्वम ने बीटा टेस्टर्स को अनरिलीज़्ड टेक्स्ट टू स्पीच मॉडल दिया।"
>
> https://gourav-shetty.github.io/sarvam-break-lab/#/ecosystem
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

### Post 7 — Token Factory critic

> The healer (Sarvam 105B) writes the rules. A different Token Factory model (DeepSeek V4.1 Flash) reviews them.
>
> Verdict on the ChaosVoice run: **ship with caveats**.
> • 4 fixes cut scores from 70 to 20–30
> • All 4 target the same markup/SSML family
> • 30 of 44 breaks remain; code-switch and currency traps still score 70
>
> A second model family as a release gate — structured JSON, 2.4s.
>
> https://gourav-shetty.github.io/sarvam-break-lab/#/ecosystem
>
> @SarvamAI @SarvamForDevs #SarvamYearEndHackathon

---

## After posting

1. Add each post link via the "Add a social post" form at https://www.sarvam.ai/year-end-hackathon#update (use the email you registered with on Luma).
2. Send a progress update through the same form ("Send an update") — the project is at **Shipped** once the README, live link and demo video are in.
3. Keep the wording above; do not add the model name or preview link in replies either.
