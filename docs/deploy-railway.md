# Deploying ChaosVoice on Railway

The live app runs on Railway: the Express server (`server/`) serves the built frontend (`web/dist`) **and** the API (`/api/read`, `/v1/audio/speech`, `/api/health`) from one URL. The key never leaves the server.

- **Project:** `chaosvoice` (service `chaosvoice`)
- **URL:** https://chaosvoice-production.up.railway.app/sarvam-break-lab/
- **Healthcheck:** `/api/health` → `{ "ok": true, "keyConfigured": true, "modelConfigured": true }`
- **Static mirror:** GitHub Pages reads `web/public/config.json` → `{ "apiBase": "https://chaosvoice-production.up.railway.app" }` and calls the Railway API (CORS allowlist via `ALLOWED_ORIGINS`).

> Do not touch any other Railway project in the workspace (for example `tomato-live`). Always check `railway status` shows `Project: chaosvoice` before running a command.

## Environment variables (set in Railway, never committed)

| Variable | Purpose |
|---|---|
| `SARVAM_API_KEY` | Sarvam API key (server-side only) |
| `TTS_MODEL` | Early-access TTS model id (confidential — never printed or exposed) |
| `PREVIEW_HOST` | Preview docs host (confidential) |
| `ALLOWED_ORIGINS` | CORS allowlist for the static mirror; `*` or a comma-separated list |
| `READ_PER_IP_HOURLY` | Per-IP `/api/read` limit (default 20) |
| `READ_GLOBAL_DAILY` | Global daily `/api/read` cap (default 400) |
| `READ_MAX_CHARS` | Max characters per `/api/read` request (default 1200) |

`PORT` is provided by Railway. `railway.json` sets the build command (`npm run web:build`), start command (`npm start`), healthcheck path and restart policy.

## Deploy / redeploy

```bash
railway status                 # must show Project: chaosvoice, service chaosvoice
railway up -c -y               # build + deploy from the current directory
railway domain                 # prints the service URL (already created)
railway logs                   # tail the running service
```

Set a variable without putting the value on the command line:

```bash
# PowerShell: read the value from .env and pipe it to Railway
$v = (Get-Content .env | Where-Object { $_ -match '^SARVAM_API_KEY=' }) -replace '^SARVAM_API_KEY=', ''
$v | railway variable set SARVAM_API_KEY --stdin
```

After changing variables, redeploy (`railway up -c -y` or `railway redeploy`) so the running container picks them up.

## Verify

```bash
curl https://chaosvoice-production.up.railway.app/api/health
curl https://chaosvoice-production.up.railway.app/api/read/config
curl -X POST https://chaosvoice-production.up.railway.app/api/read \
  -H "Content-Type: application/json" \
  -d '{"text":"**Hello** ₹500","language":"en-IN","mode":"everyday"}'
```

The last call returns `{ audio: "data:audio/mpeg;base64,...", cleaned, fixes, applied, shieldMs, chunks, language, voice, cached }`.

## Cost and abuse controls

- Per-IP sliding window (`READ_PER_IP_HOURLY`) + global daily cap (`READ_GLOBAL_DAILY`) in `server/read.ts`.
- 1,200-character cap per request; text is chunked at 500 characters with tags balanced.
- In-memory cache keyed by cleaned text + language + voice (repeat reads cost nothing).
- Curated examples are pre-generated MP3s served statically — zero API cost.
- The server never returns the model id, preview host or key; `x-litellm-model-id` is the alias `sarvam-tts`.
