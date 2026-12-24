# Expression Director

An expressive audio-drama studio built for the **Sarvam Year-End Hackathon** (Beta Testers track).

> Built with **Sarvam's latest TTS model** (early access), Sarvam 105B and Sarvam Prism.

## What it does

Paste a story or a prompt. The studio:

1. Writes a short script with emotion and sound tags (Sarvam 105B).
2. Performs each line in 2–3 takes using Sarvam's latest TTS model.
3. Picks the take that best matches the intended emotion (Sarvam Prism).
4. Stitches the winners into one playable audio scene with captions.
5. Exports a **Director's Log** — warnings, request IDs, retries and failed tags — as structured product feedback.

## Status

Scaffolding only. Product code lands after the design is approved.

## Setup

```bash
npm install
# copy .env.example to .env and fill in SARVAM_API_KEY and TTS_MODEL
npm run smoke   # one test call to confirm access
npm run dev     # local server on http://localhost:8787
```

## Confidentiality

This repository intentionally does **not** name the early-access model or link to its preview docs. The model ID is injected from an untracked `.env` (`TTS_MODEL`). Public posts and demos refer to it only as *"Sarvam's latest TTS model."*
