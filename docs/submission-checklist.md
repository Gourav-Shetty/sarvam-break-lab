# Submission checklist

**Deadline:** 12 AM IST on Dec 30, 2026 (midnight between Dec 29 and Dec 30). Dec 29 is the last full day. Aim to submit by the evening of Dec 29.

## Links

- Live ChaosVoice app (Railway — frontend + API): https://chaosvoice-production.up.railway.app/sarvam-break-lab/
- Static mirror (GitHub Pages): https://gourav-shetty.github.io/sarvam-break-lab/
- Public repo: https://github.com/Gourav-Shetty/sarvam-break-lab
- Feedback form (Tally): https://tally.so/r/EqK2bo
- Leaderboard updates: https://www.sarvam.ai/year-end-hackathon#update
- Discord: https://discord.com/invite/5rAsykttcs (channels: `💫・community-buildathons`, `🏡・community-corner`)

## 1. Final submission form (shared on Discord before the end)

Prepare these fields:

- **Team name** — solo or up to 4; every teammate registered on Luma with the same team name
- **Teammates** — names + Luma emails (solo: just you)
- **Track** — **Beta Testers**
- **Project name** — ChaosVoice
- **Problem statement** — "Beta testers get early access to an unreleased TTS model; there is no systematic way to find where it breaks, prove it, or patch it before recorded audio ships."
- **Project description** — ChaosVoice is a consumer app that reads any text aloud properly in 11 Indian languages: paste a bill, a WhatsApp forward, a medicine strip or a story, pick a mode (Everyday / Story time / Students / Developers & script writers), tap Listen, and hear it cleaned and spoken by Sarvam's latest TTS model, with a plain-language list of what was fixed. Under the hood: an autonomous red-teaming fuzzer (9 seeds → 105B mutator → 3 generations → Saaras + ffmpeg judge) + a sub-millisecond deterministic preflight shield (`shield(text)`) + a healer that compiles and verifies safe JSON rules + Attack Tree / dual-waveform / Immunize lab + cloud runner. Live on Railway (Express server + API, `/api/read` with rate limits and cache) with a GitHub Pages mirror. Ecosystem pass: Mayura 10-language expansion, Prism triage, Bulbul v4 Flash baseline, Document AI PDF preflight, Dictate differential + mic, Content Studio dubbing (Hindi + Tamil), Token Factory critic, a real Voice Agents (Samvaad) agent — ChaosVoice Preflight Line — regression-tested through the Voice Agents Tests API (12-case red-team suite: 8/12 cases, 15 behaviours passed, 6 failed, 5 not graded), and an Indus Cowork release-readiness skill (`chaosvoice-release-readiness`) that reads a 112-fact evidence pack and writes a cited ship / no-ship brief, re-checked by a deterministic citation verifier.
- **GitHub URL** — https://github.com/Gourav-Shetty/sarvam-break-lab
- **Live demo URL** — https://chaosvoice-production.up.railway.app/sarvam-break-lab/ (Railway — frontend + API; static mirror: https://gourav-shetty.github.io/sarvam-break-lab/)
- **Demo video URL** — **https://youtu.be/ZlSAupb2uJo** — 67-second launch film, 1920×1080, 30 fps (YouTube title: "ChaosVoice - One Sentence Breaks The Voice"); source `C:\Users\unusu\chaosvoice-video\v5\output\cut-v5-1080p.mp4`, phone copy `cut-v5-720p.mp4`. **Note the video ID is `ZlSAupb2uJo` (lowercase L after Z, not capital I).** Long narrated walkthrough (2:46): https://youtu.be/OEHnijj5Xxw (source `output\cut-v4.mp4`). README uses 13 stills from the v5 film (`docs/assets/film/`).
- **Sarvam products used (11)** — Sarvam's latest TTS model (early access), Saaras (STT judge), Sarvam 105B (mutator + healer), Sarvam Prism (triage + script-variant choice), Mayura / Sarvam Translate (10-language expansion), Bulbul v4 Flash (public baseline), Document AI Parse (PDF preflight), Dictate (finished-text differential + mic), Content Studio Dubbing (Hindi + Tamil), Token Factory (critic on DeepSeek V4.1 Flash), **Voice Agents (Samvaad)** — ChaosVoice Preflight Line agent, regression-tested via the Voice Agents Tests API (`runner/voice-agent.ts`, `docs/voice-agent.md`, Ecosystem → Voice Agents — Preflight Line), and **Cowork** (Indus Cowork) — the `chaosvoice-release-readiness` skill, 112-fact evidence pack and citation verifier (`cowork/`, `runner/cowork.ts`, `docs/cowork.md`, Ecosystem → Cowork — Release Readiness; saved run 27 Dec 2026: verdict `ship-with-caveats`, 6/6 claims backed, 0 mismatches). **Tick Voice Agents and Cowork on the form** — both are real usage now.

## 2. Product feedback form (+10 leaderboard points)

Open https://tally.so/r/EqK2bo and paste from `out/feedback-report.md`:

- **Full Name / Email Address / Team Name / Hackathon Name / Project Name / Project Description / GitHub or Demo URL** — the "Paste-ready summary" block at the top of the report
- Then paste "What we tested", "What broke", "Warnings", "Tag reliability", "What we'd fix first", "What delighted us" into the free-text fields
- Add the ChaosVoice findings: SSML/Markdown/closed-tag/Devanagari-tag read-aloud, the `[/LAUGH]` hybrid glitch, and the compiled shield rules
- Use the same email as Luma

## 3. Leaderboard updates

- [ ] Send an update via the form marking the project **Shipped** (+20, 30 → 50; rubric: "Final submission is in: README with setup steps, plus a working link or demo video" — all three exist). The review also re-scores the project, so send it after the polish pass.
- [ ] Project score rubric (0–10 each, up to 50): **Does it work?** (main feature start to finish) · **Sarvam depth** · **Usefulness** · **Originality** · **Polish** (easy to use, clear README and demo). Before sending the update, check the live link: Attack Tree plays audio, Shield Playground works, `#/lab` has no dead end or 404, footer links reach GitHub and the 67 s film.
- [ ] Post 1 from `docs/social-posts.md`, then add its link via "Add a social post"
- [ ] Post 2 from `docs/social-posts.md`, then add its link via "Add a social post"
- [ ] Confirm the leaderboard reflects the current points page: progress (up to 50), products (11 products = 70 once the update is reviewed), streak (5/day + 15 bonus), share (4/post up to 5 posts/day), feedback 10, Indian languages 20, live link 10, demo video 10 + README 5
- [ ] Tick **Cowork** on the leaderboard "Update your project" form (all 11 products incl. Voice Agents) — the board counts products from that form

## 4. Daily commits (streak, 3 pts/day, Dec 25–29)

- [ ] Commit on Dec 25, 26, 27, 28, 29 (the repo already has commits on Dec 25 IST)
- [ ] Keep the repo public

## 5. Human spot-check (optional but recommended)

- [ ] Run `npm run dev`, open http://localhost:8787/sarvam-break-lab/#/lab, run the suite (cached TTS → fast), and use Review mode to mark Confirmed / Not confirmed on the shortlist
- [ ] Re-run `npm run export:site && npm run web:build`, commit and push so the badges appear on the public board

## 6. Pre-submit verification

```bash
npm test
npm run check:secrets
npm run export:site
npm run web:build
```

- [ ] All tests pass
- [ ] Secret check prints `clean`
- [ ] Live URL loads and shows the latest ChaosVoice run (54 nodes / 25 breaks / max 70 / 5 immunized)
- [ ] Ecosystem tab loads: Document AI preflight, Dictate differential, Content Studio dubbing, Token Factory critic, **Voice Agents — Preflight Line** (8/12 cases, 4 failures, 5 not graded), **Cowork — Release Readiness** (`ship-with-caveats`, 6/6 claims backed, 0 mismatches)
- [ ] Hero shows 11 products including Voice Agents (Samvaad) and Cowork
- [ ] README has the live link and no model ID / preview URL
- [ ] Demo video does not show the model ID or preview URL

## 7. Known gaps / notes

- The Tally form is 4 pages; only page 1 is publicly readable, so the report is written to stand alone.
- The Showcase script is frozen in `data/showcase-script.json`; rebuilds reuse it and hit the TTS cache.
- The Lab page is local-only; the public site is static and never exposes the API key.
- ChaosVoice's cloud runner is `.github/workflows/chaos.yml` (workflow_dispatch); it commits cached data and triggers `deploy.yml` via `workflow_run`.
