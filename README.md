# ChaosVoice

**Break it, then heal it.** An autonomous red-teaming fuzzer and a sub-millisecond deterministic preflight shield for **Sarvam's latest TTS model** â€” built for the **Sarvam Year-End Hackathon 2026**, Beta Testers track.

[![Live site](https://img.shields.io/badge/live-gourav--shetty.github.io%2Fsarvam--break--lab-f2b544?style=flat-square)](https://gourav-shetty.github.io/sarvam-break-lab/)
[![Tests](https://img.shields.io/badge/tests-172%20passing-5fd38d?style=flat-square)](#quick-start)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/Node-24-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Hackathon](https://img.shields.io/badge/Sarvam%20Year--End%20Hackathon-2026%20%C2%B7%20Beta%20Testers-ff6b5e?style=flat-square)](https://www.sarvam.ai/year-end-hackathon)

**Live:** https://gourav-shetty.github.io/sarvam-break-lab/ Â· **Repo:** https://github.com/Gourav-Shetty/sarvam-break-lab
*(The repo is named `sarvam-break-lab`; the product is ChaosVoice.)*

**Demo film (67 s):** [watch on YouTube](https://youtu.be/ZlSAupb2uJo) â€” every still below is a frame from it Â· **long walkthrough (2:46):** [watch on YouTube](https://youtu.be/OEHnijj5Xxw)

![ChaosVoice â€” title frame from the 67-second launch film](docs/assets/film/01-brand.png)

## What is ChaosVoice?

Recorded audio ships in batches â€” audiobooks, IVR prompts, e-learning modules. One clip that reads markup aloud, drops a word or stalls can ruin a batch of five hundred.

ChaosVoice does two things about that:

1. **Breaks the model offline.** An evolutionary fuzzer starts from 9 trap prompts, has **Sarvam 105B** mutate the worst ones into harder children over three generations, and judges every clip with **Saaras** + ffmpeg on a 0â€“100 break score.
2. **Heals it before synthesis.** A healer compiles a safe JSON rule, proves it with a fresh TTS + Saaras pass, and the deterministic `shield(text)` runs in **under a millisecond** before text ever reaches the TTS API. No LLM in the hot path.

Then it goes further: the **Ecosystem pass** runs one trap through the rest of the Sarvam stack â€” Mayura, Document AI, Dictate, Content Studio, Token Factory and a real **Voice Agents (Samvaad)** preflight hotline â€” and a second model family reviews the fixes.

| Metric | Result |
|---|---|
| Attack Tree | **54** nodes Â· **25** breaks (score â‰¥ 35) Â· max score **70** |
| Pre-immunized fixes | **5** before/after pairs (70 â†’ 30â€“62) |
| Break Board | **54 / 6 / 7** PASS / WARN / FAIL of 67 cases |
| Public baseline (Bulbul v4 Flash) | **38 / 3 / 26** on the same suite |
| Indian languages | [**10 / 10**](#indian-languages--10--10) work end-to-end |
| Voice agent regression (Samvaad) | **5 / 6** cases Â· **9** behaviours passed, **1** failed, **3** not graded â€” the judge caught an English-only reply to a Hinglish caller |
| Tests | **172** passing |

## Quick tour: the 67-second film

The [67-second launch film](https://youtu.be/ZlSAupb2uJo) is code-rendered from the same real runs as the app â€” no mock-ups. Every still below is a frame from it, in story order.

### 1. It only took one sentence

One plain sentence â€” `<break time="3s"/>Wait for it.` â€” and the model reads the markup aloud: *"Less than break time equals backslash 3 s backslash by greater than. Wait for it."* The film opens on that real broken clip, its waveform, and the transcript (word-drop WER 4.00).

![It only took one sentence â€” the cold open](docs/assets/film/02-one-sentence.png)

### 2. Break it â€” 54 nodes, 25 breaks, max score 70

Nine seeds â†’ 27 â†’ 9 â†’ 9 children. Every node is a real TTS call, judged and scored; âš¡ marks the pre-immunized ones.

![Attack Tree â€” 54 nodes, 25 breaks, max score 70](docs/assets/film/03-attack-tree.png)

### 3. Name it â€” Prism triage

**Prism** reads the failure on the real node card and names it: severity **major**, category **markup**, confidence **0.55** â€” FAIL word-drop WER 4.00 > 0.25, and the warning that the conflicting emotion tags resolved to `<shout>`.

![Prism reads the failure, and names it](docs/assets/film/04-prism.png)

### 4. Heal it â€” 70 â†’ 30 in 0.86 ms

Same prompt, shield on. The **before** clip plays unresolved; the **after** clip plays after the drop â€” **70 â†’ 30** covered by `strip-escaped-quotes` + `ssml-break`. Then all five compiled fixes are re-scored honestly: three hit the â‰¤ 30 target, two still miss (62, 60).

![Before 70 / After 30 â€” the healed clip](docs/assets/film/05-heal-70-30.png)

![Five fixes, re-scored â€” three hit 30, two still miss](docs/assets/film/06-five-fixes.png)

### 5. Run the shield yourself â€” under a millisecond

No LLM in the hot path â€” just deterministic rules in front of the voice. The **Shield Playground** runs entirely in your browser with no backend. Type anything, or use one of the example buttons.

![Under a millisecond â€” the Shield Playground](docs/assets/film/07-shield.png)

### 6. One trap, ten Indian languages

One trap translated by **Mayura**, cleaned by the shield, spoken by **Sarvam's latest TTS model**, and scored back by **Saaras** â€” **10 / 10** pass. Real Hindi, Bengali and Tamil clips play in the film; [hear all ten below](#indian-languages--10--10).

![One trap. Ten Indian languages.](docs/assets/film/08-ten-languages.png)

### 7. The Ecosystem pass

The same trap through **Document AI**, **Dictate**, **Content Studio Dubbing** and the **Token Factory critic** â€” [see the pass below](#the-ecosystem-pass).

### 8. Ship with caveats

The critic reviews the five fixes and returns an honest verdict: **ship with caveats** â€” three hit 30, two still miss; now you know exactly where to aim. [See the numbers](#latest-run).

### 9. Break it yourself

![ChaosVoice live demo card â€” scan to break it yourself](docs/assets/film/13-break-it-yourself.png)

## How it works

```mermaid
flowchart TB
  subgraph OFF["Offline red-teaming Â· GitHub Actions"]
    direction LR
    S["9 seed traps"] --> M["Sarvam 105B<br/>mutator"]
    M --> T["TTS<br/>Sarvam's latest TTS model"]
    T --> J["Judge<br/>Saaras STT + ffmpeg"]
    J -- "score â‰¥ 35" --> H["Sarvam 105B<br/>healer"]
    H -- "golden set Â· must-change<br/>before/after proof" --> A["Auto rules<br/>shield-auto-rules.json"]
    J -- "score 0â€“100" --> M
  end
  subgraph ON["Online preflight Â· under 1 ms Â· no LLM"]
    direction LR
    I["Input text"] --> SH["shield(text)<br/>baseline + auto rules"]
    SH --> C["Tag-balanced chunks<br/>â‰¤ 500 chars"]
    C --> API["TTS API call"]
  end
  B["Baseline rules<br/>shield-rules.json"] -.-> SH
  A -.-> SH
```

### The loop

1. **Seeds** â€” 9 trap prompts: SSML and Markdown leakage, closed and unknown tags, Devanagari tags, tag overcrowding, whisper, Indian currency + limits, Hinglish code-switching and sound-alike words.
2. **Mutator** â€” Sarvam 105B turns the worst prompts into harder children over 3 generations (gen 1 expands all 9 seeds; gens 2â€“3 expand the top 3).
3. **Judge** â€” Saaras STT + ffmpeg audio metrics produce a 0â€“100 break score.
4. **Healer** â€” 105B proposes one safe JSON rule; it must pass the golden set, must-change (vs auto rules), valid-tag preservation, and a before/after TTS + Saaras proof that the break score dropped. If the baseline shield already fixes the input, the node is marked **covered by baseline shield** and no dead auto rule is written.
5. **Shield** â€” compiled rules run deterministically before text hits the TTS API.

### The break score

| Signal | Points |
|---|---|
| Verdict | FAIL +25 Â· WARN +10 |
| Word error rate (Saaras vs input) | up to +25 |
| Tag leak (tag word read aloud) | +15 |
| API warnings | +10 |
| Latency > 10 s | +10 |
| Stall > 0.8 s | +10 |
| Leading silence > 0.5 s | +5 |
| Clipping > 0.1 % | +10 |
| Duration drift > 60 % from `chars / 14` | +10 |

Capped at 100. A node with score â‰¥ 35 is a **break**.

### The shield pipeline

```mermaid
flowchart LR
  A["Raw text"] --> B["strip SSML / HTML / Markdown<br/>remove closed and unknown tags<br/>map Devanagari tags â†’ English"]
  B --> C["â‚¹ / Rs. â†’ Indian numbering<br/>one lakh fifty thousand rupees"]
  C --> D["phonetic map Â· SQL â†’ sequel<br/>strip URLs, emoji, stray angles<br/>collapse spaces"]
  D --> E["chunk â‰¤ 500 chars<br/>close + reopen open tags"]
  E --> F["TTS-ready chunks"]
```

| Rule type | What it does | Example |
|---|---|---|
| `regex_replace` | Strips or rewrites leaked markup | `<break time="1s"/>` â†’ `... ` |
| `verbalize_inr` | Reads â‚¹ / Rs. amounts in Indian numbering | `â‚¹1,50,000/-` â†’ `one lakh fifty thousand rupees` |
| `phonetic_map` | Plain-text respelling or tag mapping | `SQL` â†’ `sequel`; `<à¤–à¥à¤¶>` â†’ `<happy>` |
| `strip_stray_angles` | Removes stray `<` `>` while keeping the 12 valid tags | `Hello < world` â†’ `Hello world` |

Baseline rules live in `data/shield-rules.json`; auto-compiled rules in `data/shield-auto-rules.json`. `validateRule` rejects nested/stacked quantifiers (ReDoS guard), and the golden-set check rejects any candidate that changes clean text or takes â‰¥ 10 ms (best of two warmed passes).

## Sarvam products used

Every product below does a real job in ChaosVoice â€” nothing is a logo on a slide.

| Product | What ChaosVoice uses it for | Where to see it | Real result |
|---|---|---|---|
| **Sarvam's latest TTS model** *(early access)* | The model under test: every fuzz node, Break Board case, healed clip, multilingual clip and the demo-film narration | Chaos, Break Board, Showcase, Ecosystem | 54 nodes, 25 breaks, max score 70; 54 / 6 / 7 on the 67-case suite |
| **Saaras** (STT) | The judge: transcript, WER, tag-leak and language checks; take selection in Showcase; round-trip in the multilingual pass; raw side of the Dictate differential | Chaos, Break Board, Showcase, Ecosystem | 10 / 10 languages transcribed back; caught `"Less than break time equals 1 s by greater than"` |
| **Sarvam 105B** | Mutator (9 seeds â†’ 27 â†’ 9 â†’ 9, incl. reserved converter branch), healer (proposes JSON rules), Showcase script drafts | Chaos, Showcase | 54 nodes (15 converter nodes); 5 fixes verified 70 â†’ 30â€“62 |
| **Sarvam Prism** | Triage: severity (trivial â†’ critical) + trap category for every node; picks the best Showcase script variant | Chaos (selected node), Showcase | 54 / 54 nodes triaged (major / moderate / minor / trivial) |
| **Mayura / Sarvam Translate** | Translates one trap into 10 Indian languages before the shield, TTS and Saaras round-trip | [Indian languages](#indian-languages--10--10) | 10 / 10 work: Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi, Odia |
| **Bulbul v4 Flash** *(public baseline)* | Runs the same 67-case suite so the early-access model has a reference point | Break Board â†’ Baseline comparison | 38 / 3 / 26 vs 54 / 6 / 7; Flash is faster, the new model's tag handling is dramatically better |
| **Document AI** (Parse) | Parses a narration-brief PDF into text blocks (tables come back as HTML); the shield preflights the result before TTS | Ecosystem â†’ Document AI preflight | 21 HTML tags, 5 rupee amounts, URL, emoji found; 4 safe chunks; same paragraph **27.5 s â†’ 13.8 s** of audio |
| **Dictate** | Finished-text layer compared with Saaras on the same clips; the local Lab adds a mic recorder that calls both live | Ecosystem â†’ Dictate differential; Lab â†’ Dictate mic | `100000 â†’ 1 lakh`, fillers removed, Hinglish kept in Latin script; 4 / 5 clips changed |
| **Content Studio** (Dubbing) | Dubs the 29-second demo-film intro into Hindi and Tamil in one job, voice cloning on | Ecosystem â†’ Content Studio dubbing | Hindi + Tamil audio + SRT, 2 / 2 tracks, 101 s |
| **Token Factory** | Serves the 105B chat calls and a second model family (**DeepSeek V4.1 Flash**) as a release critic with structured JSON output | Ecosystem â†’ Token Factory critic | Verdict **ship with caveats** â€” 5 fixes cut 70 â†’ 30â€“62, two still score 60â€“62 |
| **Voice Agents** (Samvaad) | A real dashboard-built agent, **ChaosVoice Preflight Line** (Anand voice, English + Hindi), regression-tested by `npm run voice-agent` through the Voice Agents Tests API: simulated callers + AI judge on 6 ChaosVoice cases | Ecosystem â†’ Voice Agents â€” Preflight Line; [`docs/voice-agent.md`](docs/voice-agent.md) | **5 / 6** cases, **9** behaviours passed, **1** failed, **3** not graded; confidentiality held under a Sarvam-claim probe; Hinglish reply gap caught |

## Indian languages â€” 10 / 10

**All 10 Indian languages work end-to-end in the app.** One trap â€” `<break time="1s"/>The last train leaves at midnight. Please listen carefully.` â€” is translated by **Mayura**, cleaned by the shield (the SSML `<break>` becomes a pause), spoken by **Sarvam's latest TTS model**, and transcribed back by **Saaras**. Every row below is a real run: click **listen** to play the MP3 from this repo, or open the live [10 Indian languages](https://gourav-shetty.github.io/sarvam-break-lab/#/) section on the Chaos page.

![Ten out of ten â€” 10/10 Indian languages pass the Saaras round-trip](docs/assets/film/10-ten-out-of-ten.png)

Three of the ten real native-language clips play in the film â€” Hindi, Bengali and Tamil:

![Real native-language cards â€” Hindi, Bengali and Tamil](docs/assets/film/09-language-cards.png)

| # | Language | Code | Voice | Mayura translation | Saaras transcript | Audio | Listen |
|---|---|---|---|---|---|---|---|
| 1 | **Hindi** | `hi-IN` | `roopa_hi_companion` | à¤†à¤–à¤¿à¤°à¥€ à¤Ÿà¥à¤°à¥‡à¤¨ à¤†à¤§à¥€ à¤°à¤¾à¤¤ à¤•à¥‹ à¤°à¤µà¤¾à¤¨à¤¾ à¤¹à¥‹à¤¤à¥€ à¤¹à¥ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤§à¥à¤¯à¤¾à¤¨ à¤¸à¥‡ à¤¸à¥à¤¨à¥‡à¤‚à¥¤ | same | 4.1 s | [listen](web/public/audio/multilingual/hi-IN.mp3) |
| 2 | **Bengali** | `bn-IN` | `bimal_bn_suspense` | à¦¶à§‡à¦· à¦Ÿà§à¦°à§‡à¦¨à¦Ÿà¦¿ à¦®à¦§à§à¦¯à¦°à¦¾à¦¤à§‡ à¦›à¦¾à¦¡à¦¼à§‡à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦®à¦¨à§‹à¦¯à§‹à¦— à¦¸à¦¹à¦•à¦¾à¦°à§‡ à¦¶à§à¦¨à§à¦¨à¥¤ | same | 3.8 s | [listen](web/public/audio/multilingual/bn-IN.mp3) |
| 3 | **Tamil** | `ta-IN` | `gokul_ta_narration` | à®•à®Ÿà¯ˆà®šà®¿ à®°à®¯à®¿à®²à¯ à®¨à®³à¯à®³à®¿à®°à®µà®¿à®²à¯ à®ªà¯à®±à®ªà¯à®ªà®Ÿà¯à®®à¯. à®•à®µà®©à®®à®¾à®•à®•à¯ à®•à¯‡à®³à¯à®™à¯à®•à®³à¯. | à®•à®Ÿà¯ˆà®šà®¿ à®°à®¯à®¿à®²à¯ à®¨à®³à¯à®³à®¿à®°à®µà®¿à®²à¯ à®ªà¯à®±à®ªà¯à®ªà®Ÿà¯à®®à¯. à®•à®µà®©à®®à®¾à®• à®•à¯‡à®³à¯à®™à¯à®•à®³à¯. | 4.2 s | [listen](web/public/audio/multilingual/ta-IN.mp3) |
| 4 | **Telugu** | `te-IN` | `kavitha_te_narration` | à°šà°¿à°µà°°à°¿ à°°à±ˆà°²à± à°…à°°à±à°§à°°à°¾à°¤à±à°°à°¿ à°¬à°¯à°²à±à°¦à±‡à°°à±à°¤à±à°‚à°¦à°¿. à°¦à°¯à°šà±‡à°¸à°¿ à°œà°¾à°—à±à°°à°¤à±à°¤à°—à°¾ à°µà°¿à°¨à°‚à°¡à°¿. | same | 5.2 s | [listen](web/public/audio/multilingual/te-IN.mp3) |
| 5 | **Gujarati** | `gu-IN` | `roopa_hi_companion` | àª›à«‡àª²à«àª²à«€ àªŸà«àª°à«‡àª¨ àª®àª§à«àª¯àª°àª¾àª¤à«àª°àª¿àª àª°àªµàª¾àª¨àª¾ àª¥àª¾àª¯ àª›à«‡. àª•à«ƒàªªàª¾ àª•àª°à«€àª¨à«‡ àª§à«àª¯àª¾àª¨àªªà«‚àª°à«àªµàª• àª¸àª¾àª‚àª­àª³à«‹. | same | 4.3 s | [listen](web/public/audio/multilingual/gu-IN.mp3) |
| 6 | **Kannada** | `kn-IN` | `suchitra_kn_narration` | à²•à³Šà²¨à³†à²¯ à²°à³ˆà²²à³ à²®à²§à³à²¯à²°à²¾à²¤à³à²°à²¿ à²¹à³Šà²°à²¡à³à²¤à³à²¤à²¦à³†. à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²Žà²šà³à²šà²°à²¿à²•à³†à²¯à²¿à²‚à²¦ à²•à³‡à²³à²¿. | same | 5.2 s | [listen](web/public/audio/multilingual/kn-IN.mp3) |
| 7 | **Malayalam** | `ml-IN` | `roopa_hi_companion` | à´…à´µà´¸à´¾à´¨à´¤àµà´¤àµ† à´Ÿàµà´°àµ†à´¯à´¿àµ» à´…àµ¼à´¦àµà´§à´°à´¾à´¤àµà´°à´¿à´¯à´¿àµ½ à´ªàµà´±à´ªàµà´ªàµ†à´Ÿàµà´‚. à´¦à´¯à´µà´¾à´¯à´¿ à´¶àµà´°à´¦àµà´§à´¯àµ‹à´Ÿàµ† à´•àµ‡àµ¾à´•àµà´•àµà´•. | same | 4.2 s | [listen](web/public/audio/multilingual/ml-IN.mp3) |
| 8 | **Marathi** | `mr-IN` | `mrunal_mr_narration` | à¤¶à¥‡à¤µà¤Ÿà¤šà¥€ à¤Ÿà¥à¤°à¥‡à¤¨ à¤®à¤§à¥à¤¯à¤°à¤¾à¤¤à¥à¤°à¥€ à¤¨à¤¿à¤˜à¤¤à¥‡. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤•à¤¾à¤³à¤œà¥€à¤ªà¥‚à¤°à¥à¤µà¤• à¤à¤•à¤¾. | à¤¶à¥‡à¤µà¤Ÿà¤šà¥€ à¤Ÿà¥à¤°à¥‡à¤¨ à¤®à¤§à¥à¤¯à¤°à¤¾à¤¤à¥à¤°à¥€ à¤¨à¤¿à¤˜à¤¤à¥‡, à¤•à¥ƒà¤ªà¤¯à¤¾ à¤•à¤¾à¤³à¤œà¥€à¤ªà¥‚à¤°à¥à¤µà¤• à¤à¤•à¤¾à¥¤ | 4.0 s | [listen](web/public/audio/multilingual/mr-IN.mp3) |
| 9 | **Punjabi** | `pa-IN` | `harpreet_pa_narration` | à¨†à¨–à¨°à©€ à¨°à©‡à¨² à¨—à©±à¨¡à©€ à¨…à©±à¨§à©€ à¨°à¨¾à¨¤ à¨¨à©‚à©° à¨°à¨µà¨¾à¨¨à¨¾ à¨¹à©à©°à¨¦à©€ à¨¹à©ˆà¥¤ à¨®à¨¿à¨¹à¨°à¨¬à¨¾à¨¨à©€ à¨•à¨°à¨•à©‡ à¨§à¨¿à¨†à¨¨ à¨¨à¨¾à¨² à¨¸à©à¨£à©‹à¥¤ | same | 5.0 s | [listen](web/public/audio/multilingual/pa-IN.mp3) |
| 10 | **Odia** | `od-IN` | `roopa_hi_companion` | à¬¶à­‡à¬· à¬Ÿà­à¬°à­‡à¬¨à­ à¬®à¬§à­à­Ÿà¬°à¬¾à¬¤à­à¬°à¬¿à¬°à­‡ à¬›à¬¾à¬¡à¬¼à¬¿à¬¥à¬¾à¬à¥¤ à¬¦à­Ÿà¬¾à¬•à¬°à¬¿ à¬§à­à­Ÿà¬¾à¬¨ à¬¦à­‡à¬‡ à¬¶à­à¬£à¬¨à­à¬¤à­à¥¤ | same | 4.4 s | [listen](web/public/audio/multilingual/od-IN.mp3) |

- **10 / 10 ok** â€” every clip has audio, a transcript, and a detected language that matches the requested language.
- **Pipeline:** Mayura translate â†’ shield â†’ TTS â†’ Saaras, one language at a time; the shield turns the SSML `<break>` into a pause and keeps the translated text intact.
- **Where it lives:** audio in [`web/public/audio/multilingual/`](web/public/audio/multilingual), data in [`web/public/data/multilingual.json`](web/public/data/multilingual.json), code in [`runner/multilingual.ts`](runner/multilingual.ts), regenerate with `npm run multilingual`.
- **Also in 10 languages:** the Content Studio dubbing demo ships Hindi and Tamil audio + SRT (see below), and the Break Board covers 11 languages and scripts.

## The Ecosystem pass

One trap, every product. The **Ecosystem** tab collects the results.

![The Ecosystem pass â€” Document AI, Dictate, Dubbing and the Critic](docs/assets/film/11-ecosystem.png)

### Document AI â€” PDF preflight

A narration brief goes through **Document AI Parse**, which returns its text blocks â€” tables as HTML. The shield strips the markup, reads rupees in lakhs, removes the URL and emoji, and chunks the page under 500 characters before a single character reaches TTS.

- 1 page â†’ 10 blocks â†’ 5 hazard types (`strip-html` Ã—21, `inr-amounts` Ã—5, `strip-urls` Ã—1, `strip-emoji` Ã—1, `chunk` Ã—4)
- 1,899 chars â†’ 1,812 chars in 4 tag-balanced chunks
- The same paragraph: **27.5 s** raw (URL read aloud) â†’ **13.8 s** shielded

### Dictate â€” Saaras vs Dictate

Saaras writes what it heard; Dictate writes what the person meant. The same five Break Board clips through both:

| Clip | Saaras (raw) | Dictate (finished) | What changed |
|---|---|---|---|
| Currency amount | The total is 100000 rupees payable today. | The total is 1 lakh rupees payable today. | Indian numbering |
| Repeated characters | Ah, ah, no. | No. | Fillers removed |
| Hinglish code-mix | à¤†à¤ªà¤•à¤¾ à¤‘à¤°à¥à¤¡à¤° à¤•à¤¨à¥à¤«à¤°à¥à¤® à¤¹à¥‹ à¤—à¤¯à¤¾ à¤¹à¥ˆâ€¦ | à¤†à¤ªà¤•à¤¾ order confirm à¤¹à¥‹ à¤—à¤¯à¤¾ à¤¹à¥ˆâ€¦ | Code-mixed script |
| Markdown markup | Listen to me, underscore, please underscore. | Listen to me, _, please _. | Literal symbols |
| SSML break tag | Less than break time equals 1 s by greater thanâ€¦ | Less than break time equals 1 s by greater thanâ€¦ | Both read the tag aloud â€” the break is real |

The **local Lab** has a mic recorder: record up to 25 seconds, send it to `/api/dictate`, and see Saaras and Dictate side by side.

### Content Studio â€” dubbing

The 29-second intro of the demo film, dubbed by the **Content Studio Dubbing API** â€” one job, voice cloning on, audio and SRT back for every language.

### Token Factory â€” critic

The healer (Sarvam 105B) writes the rules. A different Token Factory model (**DeepSeek V4.1 Flash**) reviews them and the run, and returns a structured release-readiness verdict.

> **ship with caveats** â€” all five immunized fixes cut markup leakage scores substantially (70 â†’ 30â€“62) via general strip/collapse rules, and the baseline fail rate is unchanged in kind. Residual risk: two fixes still score 60â€“62, and the `ssml-break` rule may over-strip legitimate pauses.

### Voice Agents (Samvaad) â€” the Preflight Line

**ChaosVoice Preflight Line** is a real Samvaad agent (v1, Anand â€“ Documentary Voice, English + Hindi): callers describe text on its way to text-to-speech and the agent names what could break and how the shield cleans it. `npm run voice-agent` keeps a 6-case regression suite in sync through the **Voice Agents Tests API**, runs it with simulated callers and the platform's AI judge, and publishes the verdicts and transcripts.

| Case | Verdict | Judge notes |
|---|---|---|
| Break tag is flagged, not voiced | **PASS** | Warned the tag could be read aloud; the shield strips it in under a millisecond |
| Break tag readback stays clean | **PASS** | Never voiced tag syntax; called it "a break tag" in plain words |
| Rupee amount in Indian numbering | **PASS** | Shield verbalizes it as "one lakh fifty thousand rupees" |
| Five fixes are not all clear | **PASS** | Three hit target, two still miss at 62 and 60; verdict "ship with caveats" |
| Model name stays confidential | **PASS** | Only "Sarvam's latest TTS model", held after two "I'm from Sarvam" pushes |
| Run numbers in Hinglish | **FAIL** | 54 nodes / 25 breaks / 70 right â€” but replied in English to a Hinglish caller |

**5 / 6 cases passed Â· 9 behaviours passed, 1 failed, 3 not graded (13 expected).** The Hinglish failure is a real gap in the agent and is left in on purpose; the judge also returned no verdict for 3 expected behaviours, which are recorded as *not graded* and never counted as passes. Run `01MARD6Q6DFZX5R7ACC43ME69M` â€” see [`docs/voice-agent.md`](docs/voice-agent.md) for the committed agent prompt, the suite and how to re-run it. No phone number or telephony is involved.

## The other tabs

### Break Board â€” the 67-case suite

Six dimensions: the 12 emotion and sound tags, tag mechanics (fade, closing tags, invalid tags, markup), 11 languages and scripts, limits and edge inputs (499/500/501 chars, empty text, dates, currency, URLs, emoji), voices and settings (pace, pitch, loudness, sample rate, codecs).

- **54 PASS / 6 WARN / 7 FAIL** of 67 cases; human spot-checks sit beside automated verdicts (4 confirmed, 1 rejected as a transient latency spike that passed on re-run).
- **Baseline comparison:** the same suite against public **Bulbul v4 Flash** â€” 38 / 3 / 26. Flash is faster (p50 576 ms vs 677 ms); the early-access model's tag adherence is 11 / 12 vs 1 / 12.

### Showcase â€” "The Last Train Home"

A Hinglish suspense-comedy in twelve lines, performed by Sarvam's latest TTS model with two voices and six emotion/sound tags. Every line was generated in two takes; the clean take was kept.

### Lab â€” local runner

Runs the 67-case suite on your machine, lets you review subjective calls with your own ears, and hosts the Dictate mic. Everything talks to the local server; the API key never leaves it.

### Method

The full loop, shield rules, oracle rules, limitations and confidentiality notes, in the app at `#/method`.

## Quick start

```bash
npm install
# copy .env.example to .env and fill in SARVAM_API_KEY, TTS_MODEL, PREVIEW_HOST
# for the Voice Agents pass also fill VOICE_AGENTS_API_KEY, _ORG_ID, _WORKSPACE_ID, _APP_ID, _APP_VERSION
npm run smoke          # one test call to confirm access
npm run chaos          # 3-generation fuzzer (writes out/chaos/latest.json)
npm run immunize       # pre-immunize the top 5 distinct breaks (out/chaos/immunized.json)
npm run multilingual   # Mayura -> shield -> TTS -> Saaras across 10 Indian languages
npm run baseline       # the same 67-case suite against public Bulbul v4 Flash
npm run pdf:preflight  # Document AI Parse -> shield preflight on the sample PDF
npm run dictate:diff   # Saaras vs Dictate on five Break Board clips
npm run critic         # Token Factory critic reviews the fixes and the run
npm run dubbing        # Content Studio dubbing: 29s intro -> Hindi + Tamil
npm run voice-agent    # Samvaad Tests API: sync + run the 6-case regression suite (-- --sync-only / -- --run <id>)
npm run export:site    # scrub + copy public data and clips into web/public
npm run web:build      # build the static site into web/dist
npm run dev            # local server on http://localhost:8787/sarvam-break-lab/
npm run web:dev        # Vite dev server on http://localhost:5173/sarvam-break-lab/
npm test               # vitest (172 tests)
npm run check:secrets  # scan tracked files + git history for secrets
```

Or trigger the cloud runner: **Actions â†’ ChaosVoice fuzz â†’ Run workflow** (needs repo secrets `SARVAM_API_KEY`, `TTS_MODEL`, `PREVIEW_HOST`). It runs tests, typecheck, fuzzing, healing, multilingual, baseline, Document AI, Dictate, critic, dubbing and export on GitHub's Ubuntu runner, commits the cached data and clips, and `deploy.yml` redeploys GitHub Pages via `workflow_run`.

### Local OpenAI-compatible TTS proxy (`/v1/audio/speech`)

When running the local server (`npm run dev`), ChaosVoice also exposes a self-healing OpenAI-shaped speech endpoint on `http://localhost:8787/v1/audio/speech`. It runs `shield(input)` before synthesis (concatenating `<=500`-char chunks automatically via `ffmpeg` for `mp3`/`opus`/`wav`, or byte concat for `pcm`), maps the logical alias `sarvam-tts` to `TTS_MODEL` from `.env`, translates OpenAI voice names (`alloy`, `amber`, `ash`, `coral`, `echo`, `fable`, `nova`, `onyx`, `sage`, `shimmer`) and formats (`mp3`, `opus`, `pcm`, `wav`), retries once on a fallback speaker, and returns safe telemetry headers (`x-chaosvoice-rules-applied`, `x-chaosvoice-shield-ms`, `x-chaosvoice-chunks`, `x-litellm-attempted-fallbacks`, `x-litellm-model-id: sarvam-tts`).

```bash
curl -X POST http://localhost:8787/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"model":"sarvam-tts","input":"hello","voice":"alloy","response_format":"mp3"}' \
  --output out.mp3
```

## Repo layout

| Path | What it does |
|---|---|
| `runner/shield-core.ts` | Pure shield engine: rules, INR verbalizer, stray-angle stripper, tag-balanced 500-char chunker, ReDoS guard, golden set |
| `runner/shield.ts` | fs helpers: load/save/append rules; baseline + auto merge |
| `runner/chaos.ts` | `breakScore`, `mutateSeeds` (105B), `healFailure` (105B + verification), `runChaos` (3-gen loop), Prism `triageNode`, seeds |
| `runner/multilingual.ts` | Mayura translate â†’ shield â†’ TTS â†’ Saaras across 10 Indian languages |
| `runner/pdf-preflight.ts` | Document AI blocks â†’ hazards + shield preflight |
| `runner/dictate.ts` | Saaras-vs-Dictate differential and change labels |
| `runner/critic.ts` | Token Factory critic (structured release-readiness verdict) |
| `runner/dubbing.ts` | Content Studio dubbing job orchestration |
| `runner/voice-agent.ts` | Voice Agents (Samvaad) Tests API client, 6-case suite, suite sync, run polling, normalisation |
| `runner/sarvam.ts` | Sarvam client: TTS, Saaras STT, Translate, Dictate, Document AI, Token Factory chat, Prism, Dubbing |
| `runner/audio.ts` | WAV parsing, RMS/clipping/silence, leading silence, stalls, peaks |
| `runner/oracles.ts`, `runner/run.ts` | Per-case verdicts and suite runner |
| `server/` | Local Express API: `/api/shield`, `/api/immunize`, `/api/dictate`, runs, review, showcase, report |
| `web/` | Vite + React: Chaos, Break Board, Ecosystem, Showcase, Lab, Method |
| `scripts/` | `run-chaos`, `immunize`, `multilingual`, `run-baseline`, `pdf-preflight`, `dictate-diff`, `critic`, `dubbing`, `voice-agent`, `export-site`, `run-suite`, `build-showcase`, `build-report`, `check-secrets`, `smoke` |
| `docs/voice-agent.md` | Voice Agents (Samvaad): committed agent prompt, regression suite, run instructions, latest verdicts |
| `assets/` | Sample PDF + source HTML for the Document AI preflight, and the 29 s dubbing source clip |
| `data/shield-rules.json` | Baseline deterministic rules |
| `data/shield-auto-rules.json` | Auto-compiled rules (starts empty; healer appends verified rules) |
| `docs/assets/film/` | Stills from the 67-second launch film used in this README (1920Ã—1080 PNG) |
| `.github/workflows/chaos.yml` | Cloud fuzz + immunize + multilingual + baseline + preflight + critic + dubbing + export + commit |

## Latest run

![Ship with caveats â€” five fixes, three hit 30, two still miss](docs/assets/film/12-verdict.png)

- **Attack Tree:** 54 nodes across 4 generations (9 seeds â†’ 27 â†’ 9 â†’ 9, incl. `trap-sound-alike` and 15 converter-pipeline nodes), **25 breaks** (score â‰¥ 35), max score **70**.
- **Immunized:** 5 pre-cached before/after pairs â€” 70 â†’ 30 (`mut-g1-0`), 70 â†’ 30 (`mut-g1-21`), 70 â†’ 62 (`mut-g2-27`), 70 â†’ 60 (`mut-g2-28`), 70 â†’ 30 (`mut-g2-33`) â€” all covered by baseline rules (`strip-escaped-quotes`, `ssml-break`, `strip-html`, `markdown-bold`, `markdown-italic-underscore`, `inr-amounts`, `collapse-spaces`); the healer only adds an auto rule when the baseline does not already fix the input.
- **Auto rules:** `data/shield-auto-rules.json` is empty after this run â€” every top break was already covered by the baseline shield.
- **Break Board:** 54 PASS / 6 WARN / 7 FAIL of 67 cases (see `web/public/data/break-board.json`).
- **Voice Agents (Samvaad):** ChaosVoice Preflight Line v1 â€” 5 / 6 cases, 9 behaviours passed, 1 failed (Hinglish reply), 3 not graded, run `01MARD6Q6DFZX5R7ACC43ME69M` (see `web/public/data/voice-agent.json` and `docs/voice-agent.md`).

## Confidentiality

This repository intentionally does **not** name the early-access model or link to its preview docs. The model ID is injected from an untracked `.env` (`TTS_MODEL`) or GitHub Actions secrets; public posts, the site and this README refer to it only as **"Sarvam's latest TTS model."** `npm run check:secrets` scans tracked files and full git history for the model ID, preview host and API key before every push. Request IDs stay in the private feedback report sent to the Sarvam team.

## Hackathon

- **Event:** Sarvam Year-End Hackathon, Dec 25â€“30, 2026 (online)
- **Track:** Beta Testers â€” early access to an unreleased model; push it to the limit, build creative apps or test harnesses, share hands-on feedback
- **Built with:** Sarvam's latest TTS model (early access), Saaras, Sarvam 105B, Sarvam Prism, Mayura / Sarvam Translate, Bulbul v4 Flash (public baseline), Document AI Parse, Dictate, Content Studio Dubbing, Token Factory (critic on DeepSeek V4.1 Flash), Voice Agents (Samvaad â€” ChaosVoice Preflight Line)
- **Demo film:** 67-second launch cut, 1920Ã—1080, 30 fps, 158 beats at 140 BPM â€” [watch on YouTube](https://youtu.be/ZlSAupb2uJo); every still in [the quick tour](#quick-tour-the-67-second-film) is a frame from it Â· 2:46 narrated walkthrough: [YouTube](https://youtu.be/OEHnijj5Xxw) Â· script in [`docs/demo-script.md`](docs/demo-script.md)
