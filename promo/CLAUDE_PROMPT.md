# Sellway Pro — Claude motion-graphics production brief

You are working on the user's real local Sellway Pro repository:
C:\Users\T31\Documents\Sellway-Pro

GitHub repository: https://github.com/abdulloh042006-debug/Sellway-Pro
Active branch: feature/analytics-gemini

## Goal
Create a polished product-launch / SaaS explainer motion-graphics video for Sellway Pro in Uzbek (Latin), 16:9, 1920x1080, 30 fps. Target length 60–90 seconds. Premium modern SaaS style: deep navy, teal/cyan accents, subtle grid, glass cards, smooth easing, animated UI callouts, cursor/click highlights, clean typography, motion blur only where tasteful. Do not make it look like a generic template.

## Important working rules
- Inspect the existing project files and local promo assets before making changes:
  - promo/create-promo-video.mjs
  - promo/assets/01-dashboard.png
  - promo/assets/02-analytics.png
  - promo/assets/03-products.png
  - promo/assets/04-orders.png
  - promo/assets/05-finance.png
  - promo/assets/06-chats.png
  - promo/assets/08-uzum-guide.png
  - promo/assets/09-api-key.png
  - promo/assets/10-shop-discovery.png
  - promo/assets/11-connected-store.png
  - promo/assets/12-telegram-bot.png
  - promo/output/Sellway-Pro-Product-Tour.mp4
- These images/video are captured from the actual local Sellway interface at http://localhost:5173 using a safe demo-only API mock. They show the real UI layout but the backend response is mocked. Do not describe the mock shop as a real connected store.
- Use the genuine dashboard screenshots as the main visual source; do not replace them with fabricated UI. You may animate/crop/zoom/pan around the actual screenshots.
- The API key visible in video capture is an obvious dummy placeholder, not a real secret. Never request, display, store, or expose the user's real Uzum API token, Render secrets, Google credentials, Telegram bot token, or any other credentials.
- Never call the live Uzum Seller API or use staging API for rendering.
- Do not change production deployments, unpause Vercel, merge PR #1, or trigger a staging/production deploy.
- Do not push or merge any changes without user permission. Work locally and summarize changes.
- Do not claim the bot account is connected in a real user's workspace; present it as a Telegram integration capability.
- No invented Telegram username or fake QR. Use brand text “Sellway Pro Bot” without a handle unless a verified configured username is obtained safely from non-secret metadata.
- Do not include unconfirmed analytics/revenue numbers or fabricated performance metrics.

## Product story / required scenes
1. Opening cinematic: animated Sellway Pro identity, headline “DO‘KON BOSHQARUVI YANGI BOSQICHDA”. Subline: “Uzum Market, mahsulotlar, buyurtmalar va Telegram — barchasi yagona boshqaruv markazida.”
2. Dashboard overview: use screenshot 01-dashboard.png. Animate the top bar, sidebar, dashboard cards and a gentle camera push. Caption: “Savdo va operatsion jarayonlar — bir joyda.”
3. Analytics: use screenshot 02-analytics.png. Show sales insights and the analytics/AI section without inventing numbers or claiming unverified AI outputs.
4. Products: use screenshot 03-products.png. Show product catalogue/assortment management.
5. Orders: use screenshot 04-orders.png. Show the order workflow.
6. Finance: use screenshot 05-finance.png. Show finance, income and expenses without inventing financial values.
7. Customer chats: use screenshot 06-chats.png. Explain customer communication in one place.
8. Store linking CTA: show “Do‘konni ulash” button at the top bar, explain it is reachable throughout dashboard pages. Use screenshot 08-uzum-guide.png. Caption: “Ulash jarayoni bosqichma-bosqich.”
9. Uzum Seller instructions: profile > API keys; create a key with selected store and “Faqat o‘qish” permission. Use screenshot 09-api-key.png. Explain manager addition is not required for current read-only Seller OpenAPI integration; optional only for advanced access outside this scope.
10. Shop discovery: use screenshot 10-shop-discovery.png. Animate a secure key field and store list reveal. Caption: “API kaliti orqali do‘konni aniqlash.”
11. Connection complete: screenshot 11-connected-store.png. Caption must be clear this is a safe demo capture: “Ulangan do‘kon ko‘rinishi (demo kadr)”. Explain keys are encrypted on the server; current integration is read-only. Do not imply the screenshot confirms this user's real Uzum key works.
12. Telegram card: use screenshot 12-telegram-bot.png and show a clear Telegram logo (blue circular icon with white paper plane) as an independent visual asset. Subtitle: “Hisobni bog‘lash • Tasdiqlash • Bildirishnomalar”. Text: “Telegram bot Sellway hisobini bir martalik havola orqali bog‘lash, foydalanuvchini tasdiqlash va kerakli xizmat bildirishnomalarini olish uchun mo‘ljallangan.” Do not invent handle; label as “Sellway Pro Bot”.
13. Outro: “HAMMASI NAZORATINGIZDA” + CTA “Sellway Pro — ishni soddalashtiring.”

## Telegram brand/logo requirement
Place the provided promo/assets/telegram-logo.svg prominently on Telegram scene. If missing, create a clean SVG in assets folder: blue (#229ED9) circular field and white paper-plane glyph. Do not use a third-party logo asset that could be trademark-mismatched.

## Production deliverables
- Refine or replace promo/create-promo-video.mjs as appropriate.
- Produce final MP4 under promo/output/Sellway-Pro-Product-Tour.mp4, H.264, 1920x1080, 30 fps, AAC optional, CRF ~20–23, web-compatible.
- Keep individual PNG screenshots in promo/assets.
- Keep generation instructions in promo/README.md and storyboard in this file.
- Add a concise Uzbek subtitle/voiceover script in promo/voiceover-uz.md, scene by scene, suitable for natural professional Uzbek voice.
- Verify the final MP4 exists, decodes fully with ffmpeg/ffprobe, and report its exact duration/resolution/size. Do not report completion if any check failed.
- Ensure output file sizes are optimized, avoid committing raw intermediate WebM unless it is explicitly needed.
- Keep all work inside promo/. Do not install new dependencies unless absolutely necessary; existing Playwright and FFmpeg are available on this machine.

## Style / pacing
Fast but understandable. Use 2–3 second scene transitions, slightly slower on API instruction and Telegram explanation. Avoid dense walls of text. Use animated typography, orbiting UI fragments, elegant card reveals, data-flow lines from the store to Sellway, and a clean final brand lockup. The Telegram logo and label must be visually unmistakable.

Start by reviewing the supplied screenshots and current video. Then improve the final deliverable. At the end, give a concise list of changed files, final video path, duration, and any remaining work.