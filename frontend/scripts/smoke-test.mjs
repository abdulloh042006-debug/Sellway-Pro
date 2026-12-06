import { chromium } from "playwright-core";

const edgePath = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({ headless: true, executablePath: edgePath });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const failures = [];
page.on("pageerror", (error) => failures.push("PAGE: " + error.message));
page.on("console", (message) => {
  if (message.type() === "error") failures.push("CONSOLE: " + message.text());
});
const routes = [
  ["/login", "Tizimga kirish"],
  ["/register", "Ro\u2018yxatdan o\u2018tish"],
  ["/verify-phone", "Telefon raqamingizni tasdiqlang"],
  ["/","Savdoni boshqaring"],
  ["/dashboard","Xush kelibsiz, sotuvchi"],
  ["/dashboard/analytics","Analytics markazi"],
  ["/dashboard/products","Mahsulotlar"],
  ["/dashboard/invoices","Nakladnoylar"],
  ["/dashboard/orders","Buyurtmalar"],
  ["/dashboard/tasks","Vazifalar va jamoa"],
  ["/dashboard/finance","Moliya"],
  ["/dashboard/finance/cash-flow","Pul oqimi"],
  ["/dashboard/finance/profit","Foyda tahlili"],
  ["/dashboard/finance/expenses","Xarajatlar"],
  ["/dashboard/finance/payouts","Uzum to‘lovlari"],
  ["/dashboard/finance/tax","Soliqlar"],
  ["/dashboard/marketing","Marketing markazi"],
  ["/dashboard/marketing/campaigns","Aksiyalar"],
  ["/dashboard/stats","Statistika"],
  ["/dashboard/stats/reviews","Sharhlar tahlili"],
  ["/dashboard/business/compare","Do‘konlar taqqoslanishi"],
  ["/dashboard/business/control","Operatsion nazorat"],
  ["/dashboard/reviews","Sharhlar"],
  ["/dashboard/chats","Xaridor chatlari"],
  ["/dashboard/reports","Hisobotlar"],
  ["/dashboard/integrations","Integratsiyalar"],
  ["/dashboard/ai","AI yordamchi"],
  ["/dashboard/settings","Sozlamalar"],
  ["/dashboard/support","Yordam markazi"]
];
const results = [];
for (const [route, expected] of routes) {
  console.log("START " + route);
  try {
    const response = await page.goto("http://127.0.0.1:4173" + route, { waitUntil: "domcontentloaded", timeout: 10000 });
    await page.getByText(expected, { exact: false }).first().waitFor({ state: "visible", timeout: 5000 });
    const body = await page.locator("body").innerText();
    const ok = response?.ok() && body.includes(expected);
    results.push({ route, status: response?.status(), ok, heading: expected });
    if (!ok) failures.push(route + " did not show heading: " + expected);
    console.log((ok ? "PASS " : "FAIL ") + route);
  } catch (error) {
    console.log("FAIL " + route + " " + String(error).slice(0,180));
    results.push({ route, ok: false, error: String(error).slice(0,180) });
    failures.push(route + ": " + String(error));
  }
}

await page.goto("http://127.0.0.1:4173/dashboard/products");
await page.getByText("Uzum SKU katalogi", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
const productSearch = page.locator(".search-box input");
await productSearch.waitFor({ state: "visible", timeout: 5000 });
const searchVisible = await productSearch.count() === 1;
if (searchVisible) await productSearch.fill("Charm sumka");
const productSafety = (await page.locator("body").innerText()).includes("Uzum SKU katalogi");
results.push({ interaction: "Real SKU qidiruv maydoni", ok: searchVisible && productSafety });
if (!searchVisible || !productSafety) failures.push("Live products search control is missing");

// Product records are intentionally read-only; smoke tests must not attempt to create
// or mutate seller inventory through the marketplace integration.
await page.goto("http://127.0.0.1:4173/dashboard/orders");
await page.getByText("Buyurtmalar", { exact: false }).first().waitFor({ state: "visible", timeout: 5000 });
const financeOrdersNotice = (await page.locator("body").innerText()).includes("finance order-item");
results.push({ interaction: "Buyurtma manbasi va read-only ogohlantirish", ok: financeOrdersNotice });
if (!financeOrdersNotice) failures.push("Orders page did not disclose its read-only finance source");

await page.goto("http://127.0.0.1:4173/dashboard/chats");
await page.getByPlaceholder("Xabar yozing...").waitFor({ state: "visible", timeout: 5000 });
await page.getByPlaceholder("Xabar yozing...").fill("Salom, bu avtomatik sinov.");
await page.getByRole("button", { name: "Yuborish" }).click();
const chatWorks = await page.locator(".message-list").getByText("Salom, bu avtomatik sinov.").count() === 1;
results.push({ interaction: "Demo chatga xabar yuborish", ok: chatWorks });
if (!chatWorks) failures.push("Chat send interaction failed");

console.log(JSON.stringify({
  tested: results.length,
  passed: results.filter(item => item.ok).length,
  failures,
  results
}, null, 2));
await browser.close();
if (failures.length) process.exitCode = 1;
