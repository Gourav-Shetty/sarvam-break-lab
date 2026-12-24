# Submission checklist

**Deadline:** 12 AM IST on Dec 30, 2026 (midnight between Dec 29 and Dec 30). Dec 29 is the last full day. Aim to submit by the evening of Dec 29.

## Links

- Live Break Board: https://gourav-shetty.github.io/sarvam-break-lab/
- Public repo: https://github.com/Gourav-Shetty/sarvam-break-lab
- Feedback form (Tally): https://tally.so/r/EqK2bo
- Leaderboard updates: https://www.sarvam.ai/year-end-hackathon#update
- Discord: https://discord.com/invite/5rAsykttcs (channels: `💫・community-buildathons`, `🏡・community-corner`)

## 1. Final submission form (shared on Discord before the end)

Prepare these fields:

- **Team name** — solo or up to 4; every teammate registered on Luma with the same team name
- **Teammates** — names + Luma emails (solo: just you)
- **Track** — **Beta Testers**
- **Project name** — Sarvam Break Lab
- **Problem statement** — "Beta testers get early access to an unreleased TTS model; there is no systematic way to find where it breaks or to hand the team structured evidence."
- **Project description** — 67-case adversarial suite + public Break Board + Showcase Studio audio drama + private feedback report with request IDs
- **GitHub URL** — https://github.com/Gourav-Shetty/sarvam-break-lab
- **Live demo URL** — https://gourav-shetty.github.io/sarvam-break-lab/
- **Demo video URL** — record from `docs/demo-script.md`, upload unlisted, paste link
- **Sarvam products used** — Sarvam's latest TTS model (early access), Saaras (STT oracle), Sarvam 105B (script drafting), Sarvam Prism (script-variant choice)

## 2. Product feedback form (+10 leaderboard points)

Open https://tally.so/r/EqK2bo and paste from `out/feedback-report.md`:

- **Full Name / Email Address / Team Name / Hackathon Name / Project Name / Project Description / GitHub or Demo URL** — the "Paste-ready summary" block at the top of the report
- Then paste "What we tested", "What broke", "Warnings", "Tag reliability", "What we'd fix first", "What delighted us" into the free-text fields
- Use the same email as Luma

## 3. Leaderboard updates

- [ ] Send an update via the form marking the project **Shipped** (README + live link + demo video)
- [ ] Post 1 from `docs/social-posts.md`, then add its link via "Add a social post"
- [ ] Post 2 from `docs/social-posts.md`, then add its link via "Add a social post"
- [ ] Confirm the leaderboard shows: progress 25, products 30, streak 15, share 20, feedback 10

## 4. Daily commits (streak, 3 pts/day, Dec 25–29)

- [ ] Commit on Dec 25, 26, 27, 28, 29 (the repo already has commits on Dec 25 IST)
- [ ] Keep the repo public

## 5. Human spot-check (optional but recommended)

- [ ] Run `npm run dev`, open http://localhost:8787/sarvam-break-lab/#/lab, run the suite (cached TTS → fast), and use Review mode to mark Confirmed / Not confirmed on the shortlist (all tag-adherence + WARN/FAIL, cap 24)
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
- [ ] Live URL loads and shows the latest run
- [ ] README has the live link and no model ID / preview URL
- [ ] Demo video does not show the model ID or preview URL

## 7. Known gaps / notes

- The Tally form is 4 pages; only page 1 is publicly readable, so the report is written to stand alone.
- The Showcase script is frozen in `data/showcase-script.json`; rebuilds reuse it and hit the TTS cache.
- The Lab page is local-only; the public site is static and never exposes the API key.
