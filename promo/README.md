# Sellway Pro promo video

This folder contains the local demo capture and motion-graphics source for the Sellway Pro product tour.

## Files

- `create-promo-video.mjs` — Playwright-based local capture and MP4 generation.
- `CLAUDE_PROMPT.md` — full Uzbek product story and motion-design brief for Claude Desktop.
- `assets/` — screenshots taken from the actual local Sellway dashboard, plus the Telegram logo asset.
- `output/Sellway-Pro-Product-Tour.mp4` — rendered H.264 product tour.
- `voiceover-uz.md` — Uzbek narration script.

## Regenerate the local demo capture

Prerequisites: Node.js, dependencies already installed under `frontend/node_modules`, Microsoft Edge, and FFmpeg available on PATH.

Run from the repository root:

```powershell
node promo/create-promo-video.mjs
```

The script opens a headless local Edge session against `http://localhost:5173`. It intercepts the API calls and returns safe demo responses. The displayed API key is a dummy placeholder only. No real Uzum Seller key is used, and the script must not be changed to send requests to live Uzum or Render APIs.

The script records a WebM file temporarily in `promo/output` and converts it to a 1920×1080, 30 fps H.264 `Sellway-Pro-Product-Tour.mp4` via FFmpeg. The screenshot PNGs are kept in `promo/assets`.

The current MP4 is a 70.07-second silent visual cut, encoded as H.264 at 1920×1080 and 30 fps. The Uzbek narration is prepared separately in `voiceover-uz.md`; voice recording and final audio mix have not been added yet. Check the rendered duration and technical metadata with FFprobe after regeneration.

## Important accuracy notes

- The video contains real UI captures but uses a **mock backend** for the store discovery and connection steps.
- The connected store is a demo visual, not proof that a customer's actual Uzum Seller API key has been accepted.
- Telegram is presented as the account-linking, verification, and notification integration. A username is intentionally omitted unless it is verified from public configuration.
- Never put actual API keys, bot tokens, passwords, OAuth credentials, or Render secrets in a video, screenshot, prompt, or Git commit.
- Do not merge PR #1, unpause Vercel Production, or deploy to staging/production as part of this promo workflow.
