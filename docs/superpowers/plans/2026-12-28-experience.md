# ChaosVoice — The Experience (plan)

Date: 2026-12-28

## Task 1 — Assets + data module + tests

- Copy the 67 s film to `web/public/experience/film/chaosvoice-film-720p.mp4`; convert the 13 film stills to webp in the same folder.
- Add `web/src/lib/experience-data.ts`: pills, services, break meta + `selectExperienceBreaks(chaos)`, `experienceStats(chaos, languages)`, `experienceFaq(stats)`, frames, film path.
- Add `web/src/lib/experience-data.test.ts`: real chaos.json joins, 13 breaks with audio, pill/service clips exist, film + 13 stills exist, stats match, FAQ 4, frames 8.
- Run `npx vitest run web/src/lib/experience-data.test.ts`.

## Task 2 — Audio + video engines

- `web/src/experience/audio.ts`: `ExperienceAudio` (AudioContext, master gain, analyser, clip cache, `setEnabled`, `playClip`, `playSequence`, `stop`, `getLevel`, `playRiser`, `playTick`, `destroy`).
- `web/src/experience/video.ts`: lazy video engine (disarm, load 150% margin, play 10% margin, max 2 concurrent, idle warm 1, pause on hidden, reduced motion, `refresh`, `stats`, `destroy`).

## Task 3 — Experience page + sections + CSS

- `web/src/experience/Experience.tsx`: state (introDone, soundOn, active section, lightbox, break modal, nowPlaying), html attributes/classes, Lenis + GSAP setup, section composition.
- Components: `Gate`, `Nav`, `Hero`, `About`, `Shield`, `Showreel`, `Breaks`, `Faq`, `Frames`, `Footer`, `Lightbox`, `BreakModal`, `ClipPlayer`.
- `web/src/experience/experience.css`: all rules under `.xp`; tokens, gate, nav, hero pills, about windows, columns, services, showreel, breaks, FAQ, frames, footer, lightbox, responsive, reduced motion.
- `web/src/App.tsx`: lazy route `experience`; `web/src/main.tsx`: import `experience.css`; `web/index.html`: add Anton + Geist Mono fonts.
- `web/src/components/HeroEditorial.tsx` + `hero.css`: add "Experience" link to the top bar and hero actions; hide "Try it" on mobile if needed.

## Task 4 — Verify locally

- `npm test`, `npm run typecheck`, `npm run check:secrets`, `npm run web:build`.
- Local server + Playwright at 1440x900 and 390x844: gate -> enter -> hero, pills play audio and react, nav scroll, showreel lightbox, breaks hover/modal, FAQ, frames, footer, sound toggle, reduced motion, no console errors, no horizontal overflow, Home/lab unchanged. Screenshots.

## Task 5 — Docs, commit, deploy, verify live

- Update README/AGENTS with the experience route, assets, test counts.
- Commit + push `main`; wait CI/Deploy green; `railway status` shows `chaosvoice`; `railway up -c -y`; verify Railway + mirror with `?v=<timestamp>` at desktop and phone.
