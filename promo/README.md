# Sellway Pro — product launch film

This folder contains the local, demo-only product film, source assets, and Uzbek voiceover copy.

## Current output

- `output/Sellway-Pro-Cinematic-Launch.mp4` — cinematic product film, intended to be 1920×1080 at 30 fps, with no audio or subtitle stream. Verify the finished file with FFprobe and a full decode before publishing.
- `output/Sellway-Pro-Voiceover-UZ.txt` — separate Uzbek narration script. Add narration in the final edit; it is not muxed into the MP4.
- `voiceover-uz.md` — scene-by-scene narration guidance.
- `output/video-contact-sheet.jpg` — visual contact sheet (refresh after every final render).
- `assets/` — captured product UI and brand assets.

## Rebuild the current film

Prerequisites: Node.js, Microsoft Edge, FFmpeg/FFprobe on PATH, and installed Playwright Core under `frontend/node_modules`.

1. Start the local frontend on `http://localhost:5173`.
2. From the repository root, run:

```powershell
$env:SELLWAY_LOCAL_URL = 'http://localhost:5173'
node promo/create-cinematic-video.mjs
```

The script uses only local screenshots from `promo/assets/`. It does not call Uzum, Render, Vercel, Gmail, Telegram, or Gemini APIs. It uses no real credentials. The export is silent so the Uzbek voiceover can be recorded and mixed separately.

## Product accuracy and security

- Uzum discovery scenes are marked as demo. They do not prove a real seller key works.
- Do not place seller API keys, bot tokens, passwords, OAuth secrets, payment details, or database credentials in screenshots, video, source files, or Git commits.
- Do not change the read-only nature of the Uzum integration.
- Keep PR #1 open as Draft. Do not unpause, promote, or deploy Vercel Production as part of this workflow.
- Do not publish the video until the final output passes a full video decode and a visual review.
