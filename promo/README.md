# Sellway Pro promo video

This folder contains the local demo capture, motion-graphics source, clean UI screenshots, and Uzbek narration for the Sellway Pro product tour.

## Files

- `create-promo-video.mjs` — Playwright-based local capture and MP4 generation.
- `CLAUDE_PROMPT.md` — Uzbek product story and motion-design brief.
- `assets/` — clean screenshots captured from the local dashboard and the standalone Telegram logo asset.
- `voiceover-uz.md` — scene-by-scene Uzbek narration script.
- `output/Sellway-Pro-Voiceover-UZ.mp3` — generated Uzbek neural narration.
- `output/Sellway-Pro-Product-Tour.mp4` — final H.264 video with AAC narration.

## Regenerate the product tour

Prerequisites: Node.js, existing dependencies under `frontend/node_modules`, Microsoft Edge, FFmpeg and FFprobe on PATH, Python 3, and network access for Microsoft Edge TTS.

Install the Uzbek TTS client once:

```powershell
python -m pip install --user edge-tts
```

Run from the repository root:

```powershell
node promo/create-promo-video.mjs
```

The script captures the local frontend at `http://localhost:5173`. It intercepts the API calls and supplies safe demo-only responses for store discovery and connection. The displayed API key is a dummy placeholder only. No real Uzum Seller key is used, and the script must not send requests to live Uzum or Render APIs.

The script exports clean UI screenshots without the video captions. Captions and the Telegram logo/brand card are separate motion layers in the video; the Telegram graphic is not inserted into the dashboard's actual interface. Uzbek narration is generated with the `uz-UZ-SardorNeural` voice and muxed into the final MP4. The audio duration is automatically fitted to the visual master.

Output target: 1920×1080, 30 fps, H.264 video, AAC Uzbek voiceover, web-compatible MP4. The script probes the rendered file before reporting success.

## Accuracy and security notes

- The video contains real local UI captures, but store discovery and connection use a **mock backend**.
- The “connected store” scene is explicitly a demo view, not proof that a customer's actual Uzum Seller API key has been accepted.
- Telegram is shown as an account-linking, verification, and notification integration. No unverified username or fake QR code is shown.
- Never put actual API keys, bot tokens, passwords, OAuth credentials, or Render secrets in a video, screenshot, prompt, or Git commit.
- Do not merge PR #1, unpause Vercel Production, or deploy to staging/production as part of this promo workflow.
