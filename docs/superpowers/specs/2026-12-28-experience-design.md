# ChaosVoice — The Experience (design)

Date: 2026-12-28
Status: approved by direct user request ("build it"); built as a new route so the working app and lab stay intact.

## Intent

Turn the `dkton.at` reference (dark yellow-on-black portfolio, intro gate, huge condensed type, audio-reactive pills, video columns, showreel, projects, FAQ, photo wall, footer) into an immersive ChaosVoice experience at `#/experience`. A visitor should *feel* the product idea: raw text breaks synthetic speech, and ChaosVoice cleans it before it speaks.

## Why

The hackathon judges and visitors should be able to "enter" ChaosVoice as a world, not only read a landing page. The experience uses ChaosVoice's own real film, real before/after clips and real chaos-run data, so every sound and number on screen is evidence.

## Non-goals

- Not replacing the consumer app at `#/` or the lab pages (`#/chaos`, `#/board`, ...). The Home hero gets an "Experience" link.
- Not copying Dominik Kostolnik's copyrighted media (videos, audio, images) or the commercial GT Walsheim font. The reference's mechanics and visual language are rebuilt with ChaosVoice assets and open fonts (Anton + Geist Mono).
- No new backend, no API keys, no LLM calls in the experience.

## Assets

- Film: `web/public/experience/film/chaosvoice-film-720p.mp4` (67.7 s, 4.0 MB, real 67 s film with audio).
- Stills: 13 webp frames from the film (`01-brand.webp` ... `13-break-it-yourself.webp`, 41-115 KB each).
- Audio: existing real clips in `web/public/audio/chaos/` and `web/public/audio/` (7 hero pill clips, 3 service clips, 13 break clips, 5 immunized before/after pairs).
- Data: `web/public/data/chaos.json` (54 nodes, 25 breaks, 5 immunized pairs, real scores, WER, durations, transcripts, peaks).
- Fonts: Anton (display) + Geist Mono (mono) via Google Fonts, added to `web/index.html`.

## Sections

0. **Intro gate**: black overlay with the blurred hero pills behind, huge yellow `CHAOS` / `VOICE`, overline `DETERMINISTIC TTS PREFLIGHT`, `ENTER THE EXPERIENCE` button with corner brackets, `ENTER WITHOUT SOUND` skip, vertical `CV. / BETA TESTERS 2026` badge. Enter sets `localStorage['chaosvoice:sound']='on'`, sets `data-xp-lit` / `data-xp-done` / `data-xp-pulse-ready` on `<html>`, plays a Web Audio riser, removes the gate. Skip enters silently. Reduced motion skips the gate. `sessionStorage['chaosvoice:intro-seen']` skips it on repeat visits in the same session.
1. **Nav**: fixed. Sound toggle left (`aria-pressed`), center pill with logo + `INTRO · SHIELD · SHOWREEL · BREAKS · FAQ · FRAMES` (active highlight, scroll progress line), `TRY IT` corner-bracket button right (links to `#/`). Mobile: menu overlay with big links.
2. **Hero**: eyebrow `FOR BILLS, WHATSAPP FORWARDS & LLM MARKDOWN`, 7 audio-reactive pills (each plays a real trap clip; all pills react to the Web Audio analyser level), giant title `RAW TEXT BREAKS` / `SYNTHETIC SPEECH.`, yellow subline `WE CLEAN IT BEFORE IT SPEAKS.`, scroll cue.
3. **About**: `[ THE PROBLEM ]`, big uppercase statement with inline film-still windows and yellow highlights, scroll word reveal.
4. **Shield**: `[ WHAT IT DOES ]`, 7 tall columns with blurred film stills + yellow bars; 3 service rows (`PREFLIGHT` / `RED-TEAM` / `PROVE`) with marquee bands and real audio on hover/focus.
5. **Showreel**: pinned section, full-bleed film video, huge yellow `SHOWREEL`, 7 gradient level bars, `CLICK — WITH SOUND`; opens the film lightbox with sound and controls.
6. **Breaks**: featured break (`mut-g1-0`) with film visual, gradient title, credits, `HEAR THE DIFFERENCE` (before then after); 12 more real breaks with hover audio, waveform, tags, credits; click opens a break modal with the real text, transcript, score and a clip player.
7. **FAQ**: 4 accordions with fader/meter visuals.
8. **Frames**: 8 film stills collage, click opens the film lightbox.
9. **Footer**: links, giant `CHAOS |||| VOICE.` wordmark, grid lines, credits.

## Tech

- React route `#/experience`, lazy-loaded in `App.tsx` (`React.lazy` + `Suspense`).
- `web/src/experience/`: `Experience.tsx`, `Gate.tsx`, `Nav.tsx`, `Hero.tsx`, `About.tsx`, `Shield.tsx`, `Showreel.tsx`, `Breaks.tsx`, `Faq.tsx`, `Frames.tsx`, `Footer.tsx`, `Lightbox.tsx`, `audio.ts`, `video.ts`, `experience.css`.
- `web/src/lib/experience-data.ts` + `experience-data.test.ts`.
- GSAP 3.15.1 (ScrollTrigger, SplitText, CustomEase) + Lenis 1.3.32 + Web Audio API + native video.
- All CSS scoped under `.xp`; html classes `xp-active`, `xp-lock` and data attributes `data-xp-done`, `data-xp-lit`, `data-xp-pulse-ready` exist only while mounted and are cleaned on unmount.
- Reduced motion: skip gate, no Lenis, no scrub/parallax, static final states.
- Mobile: stacked layout, horizontal column strip, 2-column frames, menu overlay.

## Data guardrails

- Every number and clip comes from real data/files; missing data shows placeholders, never invented numbers.
- 13 breaks selected from real `chaos.json` breaks (score >= 35) with existing audio files; titles and tags are honest labels mapped from the real trap/rule data.
- Tests assert the 13 breaks, 7 pill clips, 3 service clips, film and 13 stills exist; stats match `chaos.json`.

## Success

- `#/experience` works at 1440x900 and 390x844, no console errors, no horizontal overflow, intro gate -> hero -> all sections -> footer, audio plays, film lightbox works, FAQ works, reduced motion works, Home and lab unchanged, gates green, deployed to Railway + mirror.
