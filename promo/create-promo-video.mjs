import { createRequire } from "node:module";
import { mkdir, readdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const outputDir = path.join(__dirname, "output");
const assetsDir = path.join(__dirname, "assets");
const frontendRoot = path.join(repoRoot, "frontend");
const require = createRequire(path.join(frontendRoot, "package.json"));
const { chromium } = require("playwright-core");

const BASE_URL = process.env.SELLWAY_LOCAL_URL || "http://localhost:5173";
const API_KEY_DEMO = "SELLWAY-DEMO-KEY-NOT-REAL-2026-987654";
const connection = {
  id: 7001,
  provider: "uzum",
  name: "Sellway Demo Store",
  shop_id: "7001001",
  status: "connected",
  is_read_only: true,
  last_successful_sync_at: null,
};

await mkdir(outputDir, { recursive: true });
await mkdir(assetsDir, { recursive: true });
const telegramLogoSvg = await readFile(path.join(assetsDir, "telegram-logo.svg"), "utf8");
const telegramLogoDataUri = `data:image/svg+xml;base64,${Buffer.from(telegramLogoSvg).toString("base64")}`;

const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  recordVideo: { dir: outputDir, size: { width: 1920, height: 1080 } },
  reducedMotion: "no-preference",
});
const page = await context.newPage();
let connected = false;
const browserErrors = [];

page.on("pageerror", (error) => browserErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") browserErrors.push(message.text());
});

await page.addInitScript(() => {
  sessionStorage.setItem("sellway_access_token", "promo-demo-session-token-not-valid");
  sessionStorage.setItem("sellway_workspace_id", "7001");
  sessionStorage.setItem("sellway_workspace_name", "Sellway Demo workspace");
  sessionStorage.setItem("sellway_user", JSON.stringify({ name: "Sellway Demo" }));
});

await page.route("**/api/**", async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const endpoint = url.pathname.replace(/^.*\/api/, "/api");

  if (endpoint.endsWith("/marketplaces/uzum/discover") && request.method() === "POST") {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        shops: [{ id: connection.shop_id, name: "Sellway Demo Store" }],
      }),
    });
  }

  if (endpoint === "/api/connections" && request.method() === "POST") {
    connected = true;
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ data: connection }),
    });
  }

  if (endpoint.endsWith("/api/connections") && request.method() === "GET") {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: connected ? [connection] : [] }),
    });
  }

  if (endpoint.endsWith("/api/sync-runs")) {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [] }),
    });
  }

  if (endpoint.endsWith("/api/auth/telegram/status")) {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ verified: false, account: null }),
    });
  }

  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ data: [] }),
  });
});

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const introHtml = `<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;font-family:Inter,"Segoe UI",Arial,sans-serif;color:#f7fbff}
body{background:radial-gradient(ellipse at 75% 22%,#173b58 0,transparent 34%),radial-gradient(ellipse at 15% 85%,#073b49 0,transparent 38%),linear-gradient(125deg,#07111f,#0b1c2e 58%,#101c35)}
.grid{position:absolute;inset:0;background-image:linear-gradient(#8ac8e00c 1px,transparent 1px),linear-gradient(90deg,#8ac8e00c 1px,transparent 1px);background-size:56px 56px;mask-image:linear-gradient(90deg,transparent,#000 30%,#000)}
.orb{position:absolute;border-radius:50%;filter:blur(2px);opacity:.48;animation:float 7s ease-in-out infinite alternate}
.orb.a{width:420px;height:420px;background:radial-gradient(circle,#14b8a6aa,transparent 68%);right:4%;top:9%}
.orb.b{width:300px;height:300px;background:radial-gradient(circle,#3b82f6aa,transparent 70%);left:9%;bottom:-5%;animation-delay:-3s}
@keyframes float{from{transform:translate3d(0,0,0) scale(.92)}to{transform:translate3d(-35px,25px,0) scale(1.12)}}
@keyframes rise{from{opacity:0;transform:translateY(45px)}to{opacity:1;transform:translateY(0)}}
@keyframes glow{0%,100%{box-shadow:0 0 18px #2dd4bf33}50%{box-shadow:0 0 42px #2dd4bf88}}
@keyframes sweep{from{transform:translateX(-110%)}to{transform:translateX(110%)}}
.wrap{position:relative;z-index:2;width:100%;height:100%;padding:76px 110px;display:flex;flex-direction:column;justify-content:space-between}
.eyebrow{display:inline-flex;align-items:center;gap:13px;color:#9edee5;letter-spacing:.2em;font-size:17px;font-weight:700}
.dot{width:10px;height:10px;background:#2dd4bf;border-radius:50%;box-shadow:0 0 18px #2dd4bf}
.hero{max-width:1160px;animation:rise 1.1s cubic-bezier(.2,.8,.2,1) both}
h1{font-size:92px;line-height:.99;letter-spacing:-.065em;margin:0 0 30px;font-weight:760}
h1 span{color:#53e0ce}
p{max-width:850px;color:#c6d9e7;font-size:28px;line-height:1.42;margin:0}
.tags{display:flex;gap:14px;margin-top:36px}
.tag{border:1px solid #ffffff28;background:#ffffff0d;border-radius:999px;padding:13px 20px;color:#d8eff2;font-size:15px;letter-spacing:.08em}
.cards{display:flex;gap:20px;align-self:flex-end;animation:rise 1.2s .2s both}
.card{width:235px;padding:20px 22px;border:1px solid #ffffff20;border-radius:22px;background:#ffffff0e;backdrop-filter:blur(14px);transform:translateY(0);animation:float 5s ease-in-out infinite alternate}
.card:nth-child(2){animation-delay:-2s}.card:nth-child(3){animation-delay:-4s}
.card small{color:#a5c7d8;letter-spacing:.12em;font-size:12px}.card strong{display:block;font-size:29px;margin-top:10px}
.footer{display:flex;align-items:center;justify-content:space-between;color:#88a9bb;font-size:13px;letter-spacing:.15em}
.line{height:3px;width:150px;background:#173b4a;overflow:hidden;border-radius:9px}.line:after{content:"";display:block;width:65%;height:100%;background:#2dd4bf;animation:sweep 2.8s ease-in-out infinite}
</style>
</head>
<body><div class="grid"></div><div class="orb a"></div><div class="orb b"></div>
<div class="wrap">
  <div class="eyebrow"><span class="dot"></span> SELLWAY PRO <span style="opacity:.45">/</span> PRODUCT OVERVIEW</div>
  <section class="hero">
    <h1>DO‘KON BOSHQARUVI<br/><span>YANGI BOSQICHDA</span></h1>
    <p>Uzum Market do‘koningiz, mahsulotlar, buyurtmalar va Telegram bildirishnomalari — barchasi yagona boshqaruv markazida.</p>
    <div class="tags"><span class="tag">UZUM SELLER API</span><span class="tag">READ-ONLY XAVFSIZLIK</span><span class="tag">TELEGRAM BOT</span></div>
  </section>
  <div class="cards">
    <div class="card"><small>MARKETPLACE</small><strong>Uzum</strong></div>
    <div class="card"><small>INTEGRATION</small><strong>API</strong></div>
    <div class="card"><small>MESSAGING</small><strong>Telegram</strong></div>
  </div>
  <div class="footer"><span>SELLWAY PRO · UZBEKISTAN</span><span class="line"></span><span>01 / 13</span></div>
</div></body></html>`;

await page.setContent(introHtml, { waitUntil: "domcontentloaded" });
await pause(4200);

await page.goto(BASE_URL + "/dashboard", { waitUntil: "networkidle" });
await page.waitForSelector(".topbar");
await pause(1200);

const addCaptionLayer = async () => {
  await page.evaluate(() => {
    if (document.getElementById("sellway-promo-caption")) return;
    const style = document.createElement("style");
    style.id = "sellway-promo-style";
    style.textContent = `
      @keyframes promoIn{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
      #sellway-promo-caption{position:fixed;z-index:999999;left:54px;right:54px;bottom:38px;display:flex;align-items:center;gap:24px;
        padding:20px 28px;border:1px solid #ffffff2a;border-radius:22px;background:linear-gradient(105deg,#071726ee,#0c2638e8);
        color:#f3fbff;box-shadow:0 22px 70px #0007;backdrop-filter:blur(18px);pointer-events:none;animation:promoIn .45s ease both}
      #sellway-promo-caption .promo-mark{width:52px;height:52px;border-radius:15px;background:linear-gradient(145deg,#16b8a5,#167e9e);display:grid;place-items:center;font-size:25px;font-weight:800;box-shadow:0 0 25px #2dd4bf55}
      #sellway-promo-caption .promo-copy{flex:1}
      #sellway-promo-caption .promo-step{font-size:12px;letter-spacing:.22em;color:#64decf;font-weight:800;margin-bottom:5px}
      #sellway-promo-caption .promo-title{font-size:25px;font-weight:750;letter-spacing:-.02em}
      #sellway-promo-caption .promo-desc{font-size:16px;color:#c6d8e6;margin-top:4px}
      #sellway-promo-caption .promo-brand{font-size:12px;letter-spacing:.16em;color:#9db8ca;white-space:nowrap}
    `;
    document.head.appendChild(style);
    const el = document.createElement("div");
    el.id = "sellway-promo-caption";
    el.innerHTML = '<div class="promo-mark">S</div><div class="promo-copy"><div class="promo-step"></div><div class="promo-title"></div><div class="promo-desc"></div></div><div class="promo-brand">SELLWAY PRO</div>';
    document.body.appendChild(el);
  });
};

const caption = async (step, title, description, duration = 3200) => {
  await addCaptionLayer();
  await page.evaluate(({ step, title, description }) => {
    const el = document.getElementById("sellway-promo-caption");
    el.querySelector(".promo-step").textContent = step;
    el.querySelector(".promo-title").textContent = title;
    el.querySelector(".promo-desc").textContent = description;
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "promoIn .45s ease both";
  }, { step, title, description });
  await pause(duration);
};

const saveFrame = async (fileName) => {
  // Promo captions and the Telegram logo are video-only motion layers.
  // Keep the exported PNGs as clean captures of the real dashboard UI.
  const previousVisibility = await page.evaluate(() => {
    return ["sellway-promo-caption", "sellway-telegram-overlay"].map((id) => {
      const element = document.getElementById(id);
      if (!element) return [id, null];
      const oldValue = element.style.visibility;
      element.style.visibility = "hidden";
      return [id, oldValue];
    });
  });
  try {
    await page.screenshot({
      path: path.join(assetsDir, fileName),
      fullPage: false,
      animations: "disabled",
    });
  } finally {
    await page.evaluate((entries) => {
      for (const [id, oldValue] of entries) {
        const element = document.getElementById(id);
        if (element && oldValue !== null) element.style.visibility = oldValue;
      }
    }, previousVisibility);
  }
};

await caption("02 / DASHBOARD", "Boshqaruv — bir joyda", "Savdo va operatsion jarayonlarni yagona Sellway Pro panelidan kuzating.", 2600);
await saveFrame("01-dashboard.png");

const featureScenes = [
  {
    path: "/dashboard/analytics",
    step: "03 / ANALYTICS",
    title: "Analitika va AI tahlil",
    description: "Savdo ko‘rsatkichlarini kuzating, muhim o‘zgarishlarni tahlil qiling va AI yordamidan foydalaning.",
    file: "02-analytics.png",
  },
  {
    path: "/dashboard/products",
    step: "04 / PRODUCTS",
    title: "Mahsulotlar nazorati",
    description: "Mahsulotlar ro‘yxati va assortiment holatini bitta ish maydonida boshqaring.",
    file: "03-products.png",
  },
  {
    path: "/dashboard/orders",
    step: "05 / ORDERS",
    title: "Buyurtmalar jarayoni",
    description: "Buyurtmalarni ko‘rib chiqing va savdo operatsiyalarini tartibli nazorat qiling.",
    file: "04-orders.png",
  },
  {
    path: "/dashboard/finance",
    step: "06 / FINANCE",
    title: "Moliya va tushumlar",
    description: "Moliyaviy ko‘rsatkichlar, foyda va xarajatlarni yagona paneldan kuzating.",
    file: "05-finance.png",
  },
  {
    path: "/dashboard/chats",
    step: "07 / CUSTOMER CARE",
    title: "Xaridorlar bilan aloqa",
    description: "Xaridorlar bilan chatlar va murojaatlarni bir oynada ko‘ring.",
    file: "06-chats.png",
  },
];

for (const scene of featureScenes) {
  await page.goto(BASE_URL + scene.path, { waitUntil: "networkidle" });
  await page.waitForSelector(".topbar");
  await pause(450);
  await caption(scene.step, scene.title, scene.description, 2300);
  await saveFrame(scene.file);
}

const storeButton = page.getByRole("button", { name: /Do‘konni ulash/ }).first();
await storeButton.click();
await page.getByText("API kalitini kiritish", { exact: false }).waitFor({ state: "visible" });
await caption("08 / UZUM MARKET", "Do‘konni ulashni boshlang", "Yuqori paneldagi tugma istalgan dashboard sahifasidan ulanish yo‘riqnomasini ochadi.", 3200);
await saveFrame("08-uzum-guide.png");

await page.getByRole("button", { name: /API kalitini kiritish/ }).click();
const apiInput = page.getByPlaceholder("API kalitini kiriting");
await apiInput.waitFor({ state: "visible" });
await apiInput.fill(API_KEY_DEMO);
await caption("09 / API KEY", "API kalitini kiriting", "Bu videoda faqat soxta demo kalit ishlatiladi. Haqiqiy kalit kadrga ham, faylga ham yozilmaydi.", 3200);
await saveFrame("09-api-key.png");

await page.getByRole("button", { name: "Do‘konlarni topish" }).click();
await page.getByLabel("Uzum do‘koni").waitFor({ state: "visible" });
await caption("10 / SHOP DISCOVERY", "Do‘kon avtomatik aniqlanadi", "Sellway API kalitiga tegishli do‘konlarni ro‘yxatga chiqaradi.", 3000);
await saveFrame("10-shop-discovery.png");

await page.locator(".modal-actions").getByRole("button", { name: "Do‘konni ulash" }).click();
await page.getByRole("heading", { name: "Sellway Demo Store" }).waitFor({ state: "visible", timeout: 12000 }).catch(() => {});
await page.locator(".integration-card").first().waitFor({ state: "visible" });
await caption("11 / CONNECTED", "Ulangan do‘kon ko‘rinishi — demo kadr", "Namoyish uchun demo javob ishlatilgan. Haqiqiy foydalanuvchi do‘koni API kaliti tekshirilgandan keyin ulanadi; kalit serverda shifrlanadi.", 3200);
await saveFrame("11-connected-store.png");

const telegramCard = page.locator(".telegram-integration-card");
await telegramCard.scrollIntoViewIfNeeded();

// A separate promo graphic, not a fabricated component inside the product UI.
await page.evaluate((logoSrc) => {
  if (document.getElementById("sellway-telegram-overlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "sellway-telegram-overlay";
  overlay.style.cssText = [
    "position:fixed",
    "z-index:999998",
    "top:310px",
    "right:95px",
    "width:500px",
    "min-height:175px",
    "display:flex",
    "align-items:center",
    "gap:22px",
    "padding:24px 28px",
    "border:1px solid #70d8f188",
    "border-radius:26px",
    "background:linear-gradient(120deg,#071b30f5,#0c3650f0)",
    "box-shadow:0 28px 80px #00111f88,0 0 42px #229ed944",
    "backdrop-filter:blur(18px)",
    "color:#f4fbff",
    "pointer-events:none",
    "animation:promoIn .65s cubic-bezier(.2,.8,.2,1) both"
  ].join(";");
  overlay.innerHTML = `
    <img src="${logoSrc}" alt="Telegram" style="width:108px;height:108px;flex:none;filter:drop-shadow(0 10px 28px #229ed966)"/>
    <div style="min-width:0">
      <div style="font-size:13px;letter-spacing:.22em;font-weight:800;color:#63d9ed;margin-bottom:9px">TELEGRAM INTEGRATION</div>
      <div style="font-size:29px;font-weight:800;letter-spacing:-.035em">Sellway Pro Bot</div>
      <div style="font-size:16px;line-height:1.5;color:#c2e0ee;margin-top:8px">Hisobni bog‘lash · Tasdiqlash · Bildirishnomalar</div>
    </div>`;
  document.body.appendChild(overlay);
}, telegramLogoDataUri);

await caption("12 / TELEGRAM BOT", "Telegram — bog‘lanish va xabarnomalar", "Telegram grafikasi dashboard ichidagi haqiqiy interfeys elementi sifatida emas, alohida promo qatlamida ko‘rsatiladi.", 4200);
await saveFrame("12-telegram-bot.png");

const outroHtml = `<!doctype html><html lang="uz"><head><meta charset="utf-8"/><style>
*{box-sizing:border-box}body{margin:0;height:100vh;overflow:hidden;background:radial-gradient(circle at 78% 25%,#174758,transparent 34%),linear-gradient(130deg,#07111f,#0b2032 65%,#081a2a);color:#f6fbff;font-family:Inter,"Segoe UI",Arial}
.bg{position:absolute;inset:0;background-image:linear-gradient(#ffffff08 1px,transparent 1px),linear-gradient(90deg,#ffffff08 1px,transparent 1px);background-size:56px 56px}
.wrap{position:relative;height:100%;padding:82px 116px;display:flex;flex-direction:column;justify-content:center}
.kicker{font-size:15px;letter-spacing:.24em;color:#62dece;font-weight:800;animation:up .7s both}
h1{font-size:94px;line-height:.98;letter-spacing:-.06em;margin:25px 0 22px;animation:up .8s .15s both}
h1 span{color:#5ee1d0}
p{font-size:27px;color:#c5d9e8;max-width:900px;line-height:1.4;animation:up .8s .3s both}
.list{display:flex;gap:15px;margin-top:45px;animation:up .8s .5s both}
.pill{padding:17px 22px;border:1px solid #ffffff2a;background:#ffffff12;border-radius:15px;font-size:17px}
.end{position:absolute;left:116px;right:116px;bottom:65px;display:flex;justify-content:space-between;color:#8eacbf;font-size:13px;letter-spacing:.18em}
@keyframes up{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:translateY(0)}}
@keyframes ring{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.ring{position:absolute;right:12%;top:22%;width:370px;height:370px;border:1px solid #2dd4bf55;border-radius:50%;animation:ring 20s linear infinite}
.ring:before,.ring:after{content:"";position:absolute;border:1px solid #3b82f655;border-radius:50%;inset:38px}.ring:after{inset:85px;border-color:#2dd4bf77}
</style></head><body><div class="bg"></div><div class="ring"></div><div class="wrap">
<div class="kicker">SELLWAY PRO · INTEGRATSIYALAR</div>
<h1>HAMMASI<br/><span>NAZORATINGIZDA</span></h1>
<p>Uzum Market bilan xavfsiz ulanish. Telegram orqali hisobni bog‘lash va muhim xabarlardan xabardor bo‘lish. Bitta aqlli ish maydoni.</p>
<div class="list"><span class="pill">✓ Read-only API</span><span class="pill">✓ Do‘konlar sinxronizatsiyasi</span><span class="pill">✓ Telegram bot</span></div>
</div><div class="end"><span>SELLWAY PRO</span><span>ISHNI SODDALASHTIRING.</span><span>13 / 13</span></div></body></html>`;
await page.setContent(outroHtml, { waitUntil: "domcontentloaded" });
await pause(4400);

const video = page.video();
await page.close();
await context.close();
await browser.close();

const rawPath = await video.path();
const visualPath = path.join(outputDir, "Sellway-Pro-Product-Tour-visual.mp4");
const mp4Path = path.join(outputDir, "Sellway-Pro-Product-Tour.mp4");
const narrationTextPath = path.join(outputDir, "voiceover-uz-plain.txt");
const voiceoverPath = path.join(outputDir, "Sellway-Pro-Voiceover-UZ.mp3");

// Convert the authored Uzbek Markdown script into plain text and create a
// natural Uzbek neural voice track. No Windows English voice fallback is used.
const voiceoverMarkdown = await readFile(path.join(__dirname, "voiceover-uz.md"), "utf8");
const narration = voiceoverMarkdown
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#") && line !== "---" && !/^\*\*\d+\./.test(line))
  .map((line) => line.replace(/\*\*/g, ""))
  .join("\n");
if (narration.split(/\s+/).filter(Boolean).length < 80) {
  throw new Error("Uzbek narration text is unexpectedly short; review promo/voiceover-uz.md.");
}
await writeFile(narrationTextPath, narration, "utf8");
execFileSync(process.env.PYTHON || "python", [
  "-m", "edge_tts",
  "--voice", "uz-UZ-SardorNeural",
  "--rate=-5%",
  "--pitch=-1Hz",
  "--file", narrationTextPath,
  "--write-media", voiceoverPath,
], { stdio: "inherit" });

// Render a clean visual master first, then fit the Uzbek narration to its exact
// duration and mux AAC audio into the final web-compatible MP4.
execFileSync("ffmpeg", [
  "-y", "-i", rawPath,
  "-vf", "fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2",
  "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "22",
  "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an",
  visualPath,
], { stdio: "inherit" });

const probeDuration = (filePath) => Number(execFileSync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration",
  "-of", "default=noprint_wrappers=1:nokey=1", filePath,
], { encoding: "utf8" }).trim());
const videoDuration = probeDuration(visualPath);
const voiceoverDuration = probeDuration(voiceoverPath);
const audioTempo = voiceoverDuration / videoDuration;
if (!Number.isFinite(audioTempo) || audioTempo < 0.85 || audioTempo > 1.15) {
  throw new Error(
    `Narration length (${voiceoverDuration.toFixed(2)}s) is too far from video (${videoDuration.toFixed(2)}s). Adjust promo/voiceover-uz.md before muxing.`
  );
}
const audioFilter = [
  `atempo=${audioTempo.toFixed(4)}`,
  "loudnorm=I=-16:TP=-1.5:LRA=11",
  "apad",
  `atrim=duration=${videoDuration.toFixed(3)}`,
  `afade=t=out:st=${Math.max(0, videoDuration - 1).toFixed(3)}:d=1`,
].join(",");
execFileSync("ffmpeg", [
  "-y", "-i", visualPath, "-i", voiceoverPath,
  "-map", "0:v:0", "-map", "1:a:0",
  "-filter:a", audioFilter,
  "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
  "-movflags", "+faststart", mp4Path,
], { stdio: "inherit" });

await unlink(rawPath).catch(() => {});
await unlink(visualPath).catch(() => {});

const finalMetadata = JSON.parse(execFileSync("ffprobe", [
  "-v", "error",
  "-show_entries", "format=duration,size:stream=codec_name,width,height,r_frame_rate,avg_frame_rate,nb_frames",
  "-of", "json", mp4Path,
], { encoding: "utf8" }));

console.log(JSON.stringify({
  video: mp4Path,
  voiceover: voiceoverPath,
  duration_seconds: Number(finalMetadata.format.duration).toFixed(2),
  size_bytes: Number(finalMetadata.format.size),
  streams: finalMetadata.streams,
  screenshots: await readdir(assetsDir),
  browserErrors,
}, null, 2));
if (browserErrors.length > 0) {
  console.warn("Review browser console messages above; some can originate from local integrations intentionally mocked for this product-tour recording.");
}
