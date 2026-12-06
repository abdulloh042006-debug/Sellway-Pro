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
  try {
    const response = await page.goto("http://127.0.0.1:4173" + route, { waitUntil: "domcontentloaded", timeout: 10000 });
    await page.waitForTimeout(150);
    const body = await page.locator("body").innerText();
    const ok = response?.ok() && body.includes(expected);
    results.push({ route, status: response?.status(), ok, heading: expected });
    if (!ok) failures.push(route + " did not show heading: " + expected);
  } catch (error) {
    results.push({ route, ok: false, error: String(error).slice(0,180) });
    failures.push(route + ": " + String(error));
  }
}

await page.goto("http://127.0.0.1:4173/dashboard/products");
await page.getByPlaceholder("Qidirish...").fill("Charm sumka");
const searchWorks = (await page.locator("tbody tr").count()) === 1;
results.push({ interaction: "Mahsulot qidiruvi", ok: searchWorks });
if (!searchWorks) failures.push("Product table search failed");

await page.getByRole("button", { name: /Mahsulot qo‘shish/ }).click();
const modal = page.locator(".modal-card");
const modalWorks = await modal.count() === 1;
results.push({ interaction: "Mahsulot qo‘shish modal", ok: modalWorks });
if (!modalWorks) failures.push("Create modal failed");
else {
  const fields = modal.locator("input");
  await fields.nth(0).fill("Sinov mahsuloti");
  await fields.nth(1).fill("SKU-TEST-01");
  await fields.nth(2).fill("5 dona");
  await fields.nth(3).fill("20");
  await modal.getByRole("button", { name: /Saqlash/ }).click();
  await page.getByPlaceholder("Qidirish...").fill("Sinov mahsuloti");
  const saved = await page.locator("tbody").getByText("Sinov mahsuloti").count() === 1;
  results.push({ interaction: "Yangi SKU qo‘shish", ok: saved });
  if (!saved) failures.push("Created SKU not found in local table");
}

await page.goto("http://127.0.0.1:4173/dashboard/chats");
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
