import { createRequire } from "node:module";
import { mkdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.join(__dirname, "output");
const assetsDir = path.join(__dirname, "assets");
const require = createRequire(path.join(root, "frontend", "package.json"));
const { chromium } = require("playwright-core");

const scenes = [
  { kind: "intro", label: "SELLWAY PRO  /  PRODUCT FILM", title: "DO\u2018KON BOSHQARUVI", accent: "YANGI BOSQICHDA", chips: ["UZUM MARKET", "ANALITIKA", "TELEGRAM"] },
  { file: "01-dashboard.png", label: "01  /  CONTROL CENTER", title: "BOSHQARUV", accent: "BIR MARKAZDA", move: "left" },
  { file: "02-analytics.png", label: "02  /  BUSINESS INTELLIGENCE", title: "ANALITIKA", accent: "ANIQROQ QARORLAR", move: "right" },
  { file: "03-products.png", label: "03  /  CATALOGUE", title: "MAHSULOTLAR", accent: "ASSORTIMENT NAZORATI", move: "up" },
  { file: "04-orders.png", label: "04  /  ORDER FLOW", title: "BUYURTMALAR", accent: "JARAYONLAR NAZORATI", move: "left" },
  { file: "05-finance.png", label: "05  /  FINANCE", title: "MOLIYA", accent: "TUSHUM VA XARAJATLAR", move: "right" },
  { file: "06-chats.png", label: "06  /  CUSTOMER EXPERIENCE", title: "XARIDORLAR", accent: "ALOQA BIR JOYDA", move: "up" },
  { file: "08-uzum-guide.png", label: "07  /  MARKETPLACE LINK", title: "UZUM MARKET", accent: "OSON ULASH", move: "left" },
  { file: "09-api-key.png", label: "08  /  API SECURITY", title: "API KALITI", accent: "FAQAT O\u2018QISH RUXSATI", move: "right", demo: true },
  { file: "10-shop-discovery.png", label: "09  /  SHOP DISCOVERY", title: "DO\u2018KONNI ANIQLASH", accent: "BIR NECHA QADAMDA", move: "up", demo: true },
  { file: "11-connected-store.png", label: "10  /  CONNECTION PREVIEW", title: "XAVFSIZ ULANISH", accent: "READ-ONLY INTEGRATSIYA", move: "left", demo: true },
  { file: "12-telegram-bot.png", label: "11  /  TELEGRAM", title: "TELEGRAM BOT", accent: "BOG\u2018LASH  \u2022  TASDIQLASH", move: "right" },
  { kind: "outro", label: "SELLWAY PRO  /  UZBEKISTAN", title: "SAVDO MA\u2019LUMOTLARI", accent: "SIZNING NAZORATINGIZDA" },
];

const toDataUri = async (filename) => {
  const bytes = await readFile(path.join(assetsDir, filename));
  return "data:image/png;base64," + bytes.toString("base64");
};

await mkdir(outDir, { recursive: true });
const logo = (await readFile(path.join(assetsDir, "telegram-logo.svg"), "utf8"))
  .replace(/<\?xml[^>]*>/g, "");
const logoData = "data:image/svg+xml;base64," + Buffer.from(logo).toString("base64");

const content = [];
for (const scene of scenes) {
  const img = scene.file ? await toDataUri(scene.file) : "";
  content.push({ ...scene, img });
}

const cards = content.map((scene, index) => {
  if (scene.kind === "intro") {
    return `
      <section class="scene intro" data-index="${index}">
        <div class="orbit orbit-a"></div><div class="orbit orbit-b"></div>
        <div class="mesh"></div>
        <div class="intro-brand"><span class="brand-mark">S</span><span>SELLWAY PRO</span></div>
        <div class="intro-copy">
          <div class="eyebrow">${scene.label}</div>
          <h1>${scene.title}<br><em>${scene.accent}</em></h1>
          <div class="intro-rule"></div>
          <div class="intro-chips">${scene.chips.map((c) => `<span>${c}</span>`).join("")}</div>
        </div>
        <div class="data-orbit"><i></i><i></i><i></i><i></i><b>SELLWAY</b></div>
        <div class="film-footer"><span>01 / 13</span><span>UZUM MARKET  /  SELLER WORKSPACE</span></div>
      </section>`;
  }
  if (scene.kind === "outro") {
    return `
      <section class="scene outro" data-index="${index}">
        <div class="mesh"></div><div class="outro-glow"></div>
        <div class="outro-ring ring-one"></div><div class="outro-ring ring-two"></div>
        <div class="outro-brand"><span class="brand-mark">S</span><span>SELLWAY PRO</span></div>
        <div class="outro-copy">
          <div class="eyebrow">${scene.label}</div>
          <h1>${scene.title}<br><em>${scene.accent}</em></h1>
          <div class="outro-tags"><span>UZUM</span><span>ANALYTICS</span><span>TELEGRAM</span></div>
        </div>
        <div class="film-footer"><span>SELLWAY PRO</span><span>ISHNI SODDALASHTIRING</span></div>
      </section>`;
  }
  const move = scene.move || "left";
  return `
    <section class="scene product-scene" data-index="${index}">
      <div class="mesh"></div>
      <div class="side-glow"></div>
      <div class="scene-copy">
        <div class="brand-mini"><span class="brand-mark mini">S</span> SELLWAY PRO</div>
        <div class="eyebrow">${scene.label}</div>
        <h2>${scene.title}<br><em>${scene.accent}</em></h2>
        <div class="scene-line"></div>
        <div class="scene-index">${String(index + 1).padStart(2, "0")} <span>/ 13</span></div>
      </div>
      <div class="screen-wrap move-${move}">
        <div class="screen-reflection"></div>
        <div class="screen-frame"><img src="${scene.img}" /></div>
        <div class="screen-glass"></div>
        <div class="screen-edge"></div>
      </div>
      <div class="camera-cursor"></div>
      ${scene.demo ? '<div class="demo-mark">DEMO KADR</div>' : ""}
      <div class="film-footer"><span>SELLWAY PRO  /  UZUM MARKET</span><span>READ-ONLY â€¢ DATA CONTROL</span></div>
    </section>`;
}).join("");

const html = `<!doctype html>
<html lang="uz"><head><meta charset="utf-8"/>
<style>
*{box-sizing:border-box}
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#050c18;color:#f5faff;font-family:Inter,"Segoe UI",Arial,sans-serif}
.scene{position:absolute;inset:0;width:1920px;height:1080px;overflow:hidden;opacity:0;visibility:hidden;transform:scale(1.018);transition:opacity .72s ease,transform .95s cubic-bezier(.2,.75,.2,1),visibility .72s}
.scene.active{opacity:1;visibility:visible;transform:scale(1)}
.mesh{position:absolute;inset:0;opacity:.18;background-image:linear-gradient(#8cd5e20c 1px,transparent 1px),linear-gradient(90deg,#8cd5e20c 1px,transparent 1px);background-size:58px 58px;mask-image:linear-gradient(110deg,#000,transparent 92%)}
.brand-mark{display:inline-grid;place-items:center;width:64px;height:64px;border-radius:19px;background:linear-gradient(145deg,#37e0c7,#087ca8);font-size:38px;font-weight:900;color:#052131;box-shadow:0 12px 45px #1ad2bf44}
.brand-mark.mini{width:35px;height:35px;border-radius:11px;font-size:22px}
.intro,.outro{background:radial-gradient(ellipse at 78% 36%,#124c62 0,transparent 36%),radial-gradient(ellipse at 8% 92%,#07534f 0,transparent 35%),linear-gradient(118deg,#050d1a,#0b1b2c 60%,#071526)}
.intro-brand,.outro-brand{position:absolute;left:105px;top:77px;display:flex;align-items:center;gap:18px;letter-spacing:.25em;font-weight:800;font-size:17px;color:#b5dce6}
.intro-copy,.outro-copy{position:absolute;left:112px;top:275px;max-width:1050px;z-index:4}
.eyebrow{font-size:15px;letter-spacing:.26em;color:#6ce3d4;font-weight:800;text-transform:uppercase}
h1{font-size:96px;line-height:.99;letter-spacing:-.065em;font-weight:820;margin:28px 0 0}
h1 em,h2 em{font-style:normal;color:#5de1d0}
.intro-rule{width:220px;height:4px;border-radius:5px;background:linear-gradient(90deg,#46dbc8,transparent);margin-top:40px;animation:ruleGrow 1.2s .5s both}
.intro-chips,.outro-tags{display:flex;gap:14px;margin-top:37px}
.intro-chips span,.outro-tags span{padding:13px 18px;border:1px solid #9bdeed38;background:#b0d8e710;border-radius:999px;font-size:13px;letter-spacing:.15em;color:#c7e6ec}
.orbit{position:absolute;border:1px solid #2dd4bf35;border-radius:50%;transform:rotate(-28deg)}
.orbit-a{width:920px;height:440px;right:-110px;top:220px;animation:orbit 18s linear infinite}
.orbit-b{width:720px;height:340px;right:0;top:270px;border-color:#3b82f644;animation:orbit 24s linear infinite reverse}
.data-orbit{position:absolute;right:220px;top:245px;width:480px;height:480px;border:1px solid #46d9c744;border-radius:50%;display:grid;place-items:center;animation:orbit 30s linear infinite}
.data-orbit:before,.data-orbit:after{content:"";position:absolute;inset:55px;border:1px dashed #5de1d055;border-radius:50%}
.data-orbit:after{inset:125px;border-style:solid;border-color:#3b82f644}
.data-orbit b{font-size:23px;letter-spacing:.2em;color:#a4dbe2}
.data-orbit i{position:absolute;width:16px;height:16px;border-radius:50%;background:#5de1d0;box-shadow:0 0 26px #5de1d0}
.data-orbit i:nth-child(1){top:25px;left:230px}.data-orbit i:nth-child(2){right:25px;top:230px;background:#438cf3}.data-orbit i:nth-child(3){bottom:25px;left:230px}.data-orbit i:nth-child(4){left:25px;top:230px;background:#438cf3}
.product-scene{background:radial-gradient(ellipse at 82% 28%,#103d55 0,transparent 33%),linear-gradient(125deg,#060f1d,#0b1b2c 62%,#071326)}
.side-glow{position:absolute;left:-280px;top:150px;width:850px;height:850px;background:radial-gradient(circle,#0a696b48,transparent 68%);filter:blur(10px)}
.scene-copy{position:absolute;left:100px;top:108px;width:440px;z-index:5}
.brand-mini{display:flex;align-items:center;gap:13px;color:#b7dce6;letter-spacing:.2em;font-size:14px;font-weight:800;margin-bottom:150px}
.scene-copy h2{font-size:62px;letter-spacing:-.055em;line-height:1.05;margin:24px 0 0;font-weight:820}
.scene-copy h2 em{display:inline-block;margin-top:8px;font-size:39px;line-height:1.12}
.scene-line{width:180px;height:3px;background:linear-gradient(90deg,#37dbc9,transparent);margin-top:40px}
.scene-index{margin-top:36px;font-size:17px;letter-spacing:.16em;color:#dffcff;font-weight:800}
.scene-index span{color:#678ca0}
.screen-wrap{position:absolute;left:555px;top:120px;width:1280px;height:790px;perspective:1800px;filter:drop-shadow(0 48px 80px #0009)}
.screen-frame{position:absolute;inset:0;border:1px solid #b4e3ee5a;border-radius:26px;overflow:hidden;background:#f7fafc;box-shadow:0 0 0 8px #b0e0ef08,0 26px 80px #0008;transform:rotateY(-3deg) rotateX(1.3deg);transform-origin:center center}
.screen-frame img{width:100%;height:100%;object-fit:cover;display:block;animation:cameraPush 5.5s cubic-bezier(.18,.75,.25,1) both}
.move-right .screen-frame img{animation-name:cameraRight}
.move-up .screen-frame img{animation-name:cameraUp}
.screen-glass{position:absolute;inset:0;border-radius:26px;pointer-events:none;background:linear-gradient(115deg,#ffffff10,transparent 24%,transparent 75%,#6be2d10c);border:1px solid #fff2}
.screen-reflection{position:absolute;z-index:2;top:-20%;left:-48%;height:145%;width:28%;background:linear-gradient(90deg,transparent,#fff2,transparent);transform:skewX(-22deg);animation:shine 5.5s ease-in-out infinite}
.screen-edge{position:absolute;left:4%;right:4%;bottom:-16px;height:19px;border-radius:0 0 20px 20px;background:linear-gradient(90deg,#122b3a,#5e7a8a,#102b3c);opacity:.9}
.camera-cursor{position:absolute;z-index:8;width:48px;height:48px;border:2px solid #42decf;border-radius:50%;box-shadow:0 0 0 9px #42decf20,0 0 45px #42decf77;left:76%;top:27%;animation:cursorMove 5s ease-in-out infinite;pointer-events:none}
.demo-mark{position:absolute;right:95px;top:78px;z-index:8;padding:10px 16px;border:1px solid #ffd27777;border-radius:99px;color:#ffe1a5;background:#2f2718bb;font-size:11px;font-weight:900;letter-spacing:.2em}
.film-footer{position:absolute;left:100px;right:100px;bottom:42px;display:flex;justify-content:space-between;color:#7596a9;font-size:12px;letter-spacing:.2em;font-weight:700}
.outro-glow{position:absolute;right:8%;top:16%;width:600px;height:600px;background:radial-gradient(circle,#0b8b8a55,transparent 68%);filter:blur(14px)}
.outro-ring{position:absolute;right:7%;top:20%;width:600px;height:600px;border:1px solid #37d7c555;border-radius:50%;animation:orbit 24s linear infinite}
.ring-two{right:12%;top:25%;width:500px;height:500px;border-color:#418af355;animation-direction:reverse}
.outro-copy{top:300px}
.outro-copy h1{font-size:76px}
.outro-tags{margin-top:54px}
@keyframes cameraPush{0%{transform:scale(1) translate3d(0,0,0)}100%{transform:scale(1.105) translate3d(-1.2%,-.4%,0)}}
@keyframes cameraRight{0%{transform:scale(1.06) translate3d(-1.3%,0,0)}100%{transform:scale(1.14) translate3d(1.5%,-.5%,0)}}
@keyframes cameraUp{0%{transform:scale(1.02) translate3d(0,1%,0)}100%{transform:scale(1.12) translate3d(-.7%,-1.5%,0)}}
@keyframes shine{0%,100%{left:-48%;opacity:0}30%{opacity:.9}70%{opacity:0}100%{left:120%}}
@keyframes cursorMove{0%{left:76%;top:27%;transform:scale(.8)}45%{left:49%;top:53%;transform:scale(1.12)}100%{left:68%;top:72%;transform:scale(.85)}}
@keyframes orbit{to{transform:rotate(332deg)}}
@keyframes ruleGrow{from{width:0;opacity:0}to{width:220px;opacity:1}}
</style></head><body>
${cards}
<script>
const scenes=[...document.querySelectorAll(".scene")];
let index=0;
function activate(i){
  scenes.forEach((scene,j)=>scene.classList.toggle("active",j===i));
}
activate(0);
window.runFilm=async()=>{
  for(let i=0;i<scenes.length;i++){
    if(i!==0){activate(i);}
    await new Promise(resolve=>setTimeout(resolve,5000));
  }
};
</script>
</body></html>`;

const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } } });
const page = await context.newPage();
page.on("pageerror", (error) => console.error("PAGE ERROR:", error.message));
await page.setContent(html, { waitUntil: "load" });
const video = page.video();
await page.evaluate(() => window.runFilm());
await page.waitForTimeout(500);
const rawPath = await video.path();
await page.close();
await context.close();
await browser.close();

const finalPath = path.join(outDir, "Sellway-Pro-Cinematic-Launch.mp4");
execFileSync("ffmpeg", [
  "-y", "-i", rawPath,
  "-vf", "fps=30,scale=1920:1080,format=yuv420p",
  "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
  "-movflags", "+faststart", finalPath,
], { stdio: "inherit" });
await unlink(rawPath).catch(() => {});
const report = JSON.parse(execFileSync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration,size:stream=codec_name,width,height,r_frame_rate",
  "-of", "json", finalPath,
], { encoding: "utf8" }));
console.log(JSON.stringify({
  output: finalPath,
  duration_seconds: Number(report.format.duration).toFixed(2),
  size_bytes: Number(report.format.size),
  streams: report.streams,
  subtitles: false,
  voiceover_audio: false,
}, null, 2));
