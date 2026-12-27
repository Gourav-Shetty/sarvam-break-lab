# Hero editorial redesign (consumer Home) — design

Date: 2026-12-27
Status: approved (user said "Go!" with 4 calls)

## Intent

Replace the dark cinematic hero (`.cv-hero`: glow blobs, 3D orb, phone mockup, floating pills, marquee) on the consumer Home page with a Swiss print-editorial / audio-instrument hero that matches the v5 film palette. Only the hero changes. `#demo`, `#fixes`, `#modes` and the proof section stay below it, separated by a full-width 2px `#0E1014` border. Lab routes (`#/chaos`, `#/board`, `#/ecosystem`, `#/showcase`, `#/lab`, `#/method`) keep their dark theme and components (AttackFlow, RunTable, NodeDrawer).

## Goals / non-goals

- Goals: cream `#F3EFE6` hero with 1px `#D8D3C8` hairlines; top instrument bar (single nav); 45/55 editorial split; ledger computed from run data; interactive "Live Audio Diff" console bound to 3 real before/after pairs from `web/public/data/chaos.json` `immunized[]`; live shield timing from `performance.now()`; CTAs scroll smoothly to `#demo` and link to `#/chaos`.
- Non-goals: restyling sections below the hero, touching lab pages, re-running pipelines, changing the shield or server.

## Constraints

- No glowing blobs/orbs/radial glows, no gradient text, no phone mockup, no floating pills, no Inter in the hero display, no em dashes in new copy, no bubbly 16px cards. Radii 2–4px. Hover only border-color/colour, active `translateY(1px)`.
- All hero tokens and font families scoped under `.hero-editorial`; never on `:root`.
- No fake specimens, transcripts or timing. Specimens: `mut-g1-0` ("01 SSML + TAGS", cleanest audible win: WER 4.00→0, 10.24s→2.48s), `mut-g2-28` ("02 HINGLISH + RUPEE", real Devanagari shielded transcript), `mut-g2-33` ("03 MARKDOWN + HTML", WER 5.83→0). All text, annotations, transcripts, waveform peaks, leading-silence, durations and MP3s come from those objects.
- Ledger from data: `chaos.summary.total`, `chaos.summary.breaks`, `LANGUAGES.length`, runtime derived from the slowest `immunized[].elapsedMs` (`<1MS` when < 1).
- Fonts: add Bricolage Grotesque, JetBrains Mono, Plus Jakarta Sans via Google Fonts; keep Noto Sans Devanagari in the same link for the Hindi transcript.
- Routing fix: hash values `#demo`, `#fixes`, `#modes` are in-page anchors, not routes (they currently fall through to "Not found"); lab routes behave as before.

## Approaches considered

1. Keep the old hero and add a second cream band above it — rejected: duplicates nav/hero, dead weight.
2. Rewrite the hero in place as `HeroEditorial.tsx` + `hero.css` with a pure data/diff module `hero-data.ts` — chosen: isolated, testable, no impact on the rest of `Home.tsx` or the lab.
3. New page/route for the hero — rejected: Home is the product.

## Parts

- `web/src/lib/hero-data.ts`: `HERO_SPECIMENS`, `selectHeroSpecimens(chaos)`, `buildDiff(raw, shielded, applied)`, `heroLedger(chaos, languageCount)`, `shieldReadout(ms)`. Pure; unit + real-data tests.
- `web/src/lib/route.ts`: `routeFromHash(hash)` treating `#demo`/`#fixes`/`#modes` as Home.
- `web/src/components/HeroEditorial.tsx`: top bar, split, ledger, console (tabs with arrow-key support, RAW/SHIELDED toggle, inline diff annotations + mobile tag strip, Saaras transcript readout, audio deck with real MP3s, click/keyboard waveform seek, amber leading-silence overlay, measured shield readout). Loads `chaos.json` and shield rules; handles loading/data-unavailable states.
- `web/src/hero.css`: all hero styling, scoped under `.hero-editorial`.
- `web/src/pages/Home.tsx`: renders `<HeroEditorial reduce={...} />`; old hero markup and orb imports removed.
- `web/src/consumer.css`: old `.cv-hero*`/orb/phone/marquee/cta rules removed; rest untouched.
- `web/index.html`: fonts link adds Bricolage Grotesque, JetBrains Mono, Plus Jakarta Sans (Noto Sans Devanagari kept).
- `web/src/App.tsx` + `web/src/main.tsx`: route helper; hero.css imported after consumer.css.

## Review focus

- Long raw specimens wrapping under annotations on desktop; annotations must not overlap or clip.
- 390px phone: tabs, toggle, specimen text, transcript and deck must fit without horizontal page scroll; Hindi transcript renders in Noto Sans Devanagari.
- Switching tab/view while audio is playing must not keep the previous clip audible or leak two tracks.
- Data fetch failure (`chaos.json` missing) must not crash or show fabricated numbers.
- Existing in-page anchors (`#demo`, `#fixes`, `#modes`) must scroll, not route to "Not found"; `#/chaos` and `#/board` must look and behave exactly as before.
