import { chromium } from "playwright-core";

const edgePath = process.env.EDGE_PATH || (process.platform === "win32" ? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" : undefined);
const browser = await chromium.launch({ headless: true, executablePath: edgePath });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
// Keep the suite independent of external font delivery.
await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
const failures = [];
let googleSdkLoads = 0;
let telegramSdkLoads = 0;
if (process.env.TEST_IDENTITY_RETRY === "1") {
  await page.route("https://accounts.google.com/gsi/client", (route) => route.fulfill({
    contentType: "application/javascript",
    body: ++googleSdkLoads === 1 ? "" :
      'window.google = {accounts:{id:{initialize(){},renderButton(el){el.textContent = "Google sinov tugmasi";}}}};'
  }));
  await page.route("https://oauth.telegram.org/js/**", (route) => route.fulfill({
    contentType: "application/javascript",
    body: ++telegramSdkLoads === 1 ? "" : 'window.Telegram = {Login:{auth(){}}};'
  }));
  await page.route("**/api/auth/*/nonce", route => route.fulfill({ json: { nonce: "synthetic-nonce" } }));
}
page.on("pageerror", (error) => failures.push("PAGE: " + error.message));
page.on("console", (message) => {
  if (message.type() === "error") failures.push("CONSOLE: " + message.text());
});
const routes = [
  ["/login", "Tizimga kirish"],
  ["/register", "SavdoPilot’ni boshlang"],
  ["/verify-phone", "Telegram orqali tasdiqlash"],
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
  ["/dashboard/ai","Savdo yordamchisi"],
  ["/dashboard/settings","Sozlamalar"],
  ["/dashboard/support","Yordam markazi"]
];
const results = [];
if (process.env.TEST_IDENTITY_RETRY === "1") {
  try {
    await page.goto("http://127.0.0.1:4173/login");
    await page.getByRole("button", { name: "Google’ni qayta sinash" }).click({ timeout: 5000 });
    await page.getByText("Google sinov tugmasi").waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "Telegram’ni qayta sinash" }).click({ timeout: 5000 });
    const telegram = page.getByRole("button", { name: "Telegram orqali kirish" });
    await telegram.evaluate(el => new Promise((resolve) => {
      if (!el.disabled) return resolve();
      const observer = new MutationObserver(() => {
        if (!el.disabled) { observer.disconnect(); resolve(); }
      });
      observer.observe(el, { attributes: true, attributeFilter: ["disabled"] });
      setTimeout(() => { observer.disconnect(); resolve(); }, 4500);
    }), undefined, { timeout: 5000 });
    const recovered = await telegram.isEnabled() && googleSdkLoads === 2 && telegramSdkLoads === 2;
    if (!recovered) failures.push("Provider retry did not recover with exactly two SDK requests each");
    results.push({ interaction: "OAuth skripti yuklanmasa qayta sinash", ok: recovered });
  } catch (error) {
    results.push({ interaction: "OAuth skripti yuklanmasa qayta sinash", ok: false });
    failures.push("Provider retry: " + error.message);
  }
}
if (process.env.TEST_AUTH_RESPONSE === "1") {
  const authPage = await browser.newPage();
  const email = "verify@example.test";
  try {
    for (const mode of ["register", "login"]) {
      const endpoint = "**/api/auth/" + mode;
      let posts = 0;
      await authPage.route(endpoint, (route) => {
        posts++;
        return route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Starting</h1>" });
      });
      await authPage.goto("http://127.0.0.1:4173/" + mode);
      const input = authPage.locator('[name="email"]');
      await input.fill(email);
      if (mode === "login") await authPage.locator('[name="password"]').fill("Synthetic-test-only");
      await authPage.locator('form.email-auth button[type="submit"]').click();
      await authPage.getByRole("status").filter({ hasText: "qayta urinib ko‘ring" }).waitFor({ timeout: 5000 });
      const ok = new URL(authPage.url()).pathname === "/" + mode &&
        await input.inputValue() === email &&
        await authPage.evaluate(() => !sessionStorage.getItem("sellway_access_token")) &&
        posts === 1;
      results.push({ interaction: mode + " HTML javobida maydon va sahifa saqlanadi", ok });
      if (!ok) failures.push(mode + " treated an HTML response as successful or retried");
      await authPage.unroute(endpoint);
    }
  } catch (error) {
    failures.push("Unexpected auth response: " + error.message);
  } finally { await authPage.close(); }
}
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

const brandChecks = [
  ["/", ".landing-nav .brand-lockup img", "savdopilot-logo-animated-winter.svg"],
  ["/login", ".brand-lockup img", "savdopilot-logo-dark-winter.svg"],
  ["/verify-phone", ".brand-lockup img", "savdopilot-logo-light-winter.svg"],
  ["/dashboard", ".sidebar-brand img", "favicon-winter.svg"],
];
for (const [path, selector, asset] of brandChecks) {
  await page.goto("http://127.0.0.1:4173" + path);
  const logo = page.locator(selector).first();
  await logo.waitFor({ timeout: 5000 });
  const loaded = await logo.evaluate((image) => image.complete && image.naturalWidth > 0);
  const ok = loaded && (await logo.getAttribute("src"))?.endsWith(asset);
  results.push({ interaction: path + " logosi", ok });
  if (!ok) failures.push("Wrong or unloaded logo at " + path);
}

const mobileBrand = await browser.newPage({ viewport: { width: 360, height: 740 }, reducedMotion: "reduce" });
await mobileBrand.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
await mobileBrand.goto("http://127.0.0.1:4173");
const mobileLogo = mobileBrand.locator(".brand-lockup img").first();
const position = await mobileLogo.boundingBox();
const mobileLogoFits = position && position.width > 100 && position.x >= 0 && position.x + position.width <= 360;
const icon = await mobileBrand.locator('link[rel="icon"]').getAttribute("href");
await mobileBrand.goto("http://127.0.0.1:4173/savdopilot-logo-animated-winter.svg");
const motionDisabled = await mobileBrand.locator(".route").evaluate((route) => {
  const style = window.getComputedStyle(route);
  return style.animationName === "none" && style.strokeDashoffset === "0px";
});
const mobileBrandOk = mobileLogoFits && motionDisabled && icon === "/favicon-winter.svg";
results.push({ interaction: "Telefon logosi, favicon va harakatni kamaytirish", ok: mobileBrandOk });
if (!mobileBrandOk) failures.push("Responsive or reduced-motion logo check failed");
await mobileBrand.goto("http://127.0.0.1:4173/login");
const form = await mobileBrand.locator(".login-form-wrap").boundingBox();
const aside = await mobileBrand.locator(".login-aside").boundingBox();
const mobileLoginFirst = Boolean(form && aside && form.y < aside.y);
results.push({ interaction: "Telefonda kirish shakli birinchi ko‘rinadi", ok: mobileLoginFirst });
if (!mobileLoginFirst) failures.push("Mobile login form is below the marketing panel");
await mobileBrand.getByRole("button", {name:"Parolni unutdingizmi?"}).click();
await mobileBrand.goto("http://127.0.0.1:4173/login#reset=" + "a".repeat(64));
await mobileBrand.getByRole("heading", {name:"Yangi parol"}).waitFor({timeout:5000});
const sameTabReset = await mobileBrand.locator('input[name="password_confirmation"]').isVisible()
  && !new URL(mobileBrand.url()).hash;
results.push({ interaction: "Shu oynada parol tiklash havolasi ochiladi", ok: sameTabReset });
if (!sameTabReset) failures.push("Same-tab reset link does not open its form or clear its fragment");
await mobileBrand.goto("http://127.0.0.1:4173/dashboard");
const drawer = mobileBrand.locator("#dashboard-sidebar");
const openMenu = mobileBrand.getByRole("button", {name: "Asosiy menyuni ochish"});
await openMenu.waitFor();
const hiddenBefore = (await drawer.evaluate(el => getComputedStyle(el).visibility)) === "hidden"
  && (await openMenu.getAttribute("aria-expanded")) === "false";
await openMenu.click();
const drawerOpen = await drawer.isVisible()
  && (await openMenu.getAttribute("aria-expanded")) === "true"
  && (await drawer.evaluate(el => getComputedStyle(el).transitionDuration)) === "0s";
await mobileBrand.getByRole("button", {name: "Asosiy menyuni yopish"}).click();
const mobileDrawerOk = hiddenBefore && drawerOpen && !(await drawer.isVisible());
results.push({ interaction: "Mobil menyu nomlari, ochilish holati va kam harakat", ok: mobileDrawerOk });
if (!mobileDrawerOk) failures.push("Mobile drawer accessibility or reduced-motion check failed");
await mobileBrand.close();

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
await page.getByRole("heading", { name: "Buyurtmalar", level: 1 }).waitFor({ state: "visible", timeout: 5000 });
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

await page.goto("http://127.0.0.1:4173/dashboard/settings");
await page.getByText("Hozir demo rejimdasiz", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
const demoSettingsBody = await page.locator("body").innerText();
const fakeSettingsHidden = !demoSettingsBody.includes("demo@example.local") && !demoSettingsBody.includes("7 kun bepul");
results.push({ interaction: "Demo sozlamalarda soxta profil va tarifni yashirish", ok: fakeSettingsHidden });
if (!fakeSettingsHidden) failures.push("Demo settings exposed placeholder account or subscription details");

await page.getByRole("button", { name: "Do‘konlar" }).click();
const workspaceDemoGuard = (await page.locator("body").innerText()).toLowerCase().includes("haqiqiy savdopilot hisob sessiyasi topilmadi");
results.push({ interaction: "Workspace sozlamalarida demo holatini oshkor ko‘rsatish", ok: workspaceDemoGuard });
if (!workspaceDemoGuard) failures.push("Workspace settings did not show demo-session state");

await page.getByRole("button", { name: "Jamoa", exact: true }).click();
const teamDemoGuard = (await page.locator("body").innerText()).toLowerCase().includes("jamoa va obuna bo‘yicha hech qanday soxta ma’lumot");
results.push({ interaction: "Jamoa bo‘limida soxta a’zolarni yashirish", ok: teamDemoGuard });
if (!teamDemoGuard) failures.push("Demo team settings exposed placeholder members");

await page.getByRole("button", { name: "Tarif va obuna", exact: true }).click();
const planDemoGuard = !(await page.locator("body").innerText()).includes("SavdoPilot Start") && !(await page.locator("body").innerText()).includes("Konfiguratsiyadagi narx");
results.push({ interaction: "Demo obunada soxta tarif narxlarini yashirish", ok: planDemoGuard });
if (!planDemoGuard) failures.push("Demo subscription settings exposed placeholder plan prices");

await page.goto("http://127.0.0.1:4173/dashboard/analytics");
const inventoryPanel = page.locator(".analytics-stock-scheme");
await inventoryPanel.first().getByText("FBO bo‘yicha ombor xavfi hali hisoblanmagan.").waitFor();
const unknownStock = await inventoryPanel.last().getByText("FBS bo‘yicha ombor xavfi hali hisoblanmagan.").isVisible()
  && await inventoryPanel.getByText("0 ta xavf", { exact: true }).count() === 0;
results.push({ interaction: "Omborda ma’lumot yo‘qligini nol xavfdan ajratish", ok: unknownStock });
if (!unknownStock) failures.push("Missing inventory data was presented as zero alerts");

await page.goto("http://127.0.0.1:4173/dashboard/integrations");
await page.getByRole("heading", { name: "Telegram", exact: true }).waitFor({ state: "visible", timeout: 5000 });
const telegramDemoGuard = (await page.locator("body").innerText()).includes("Tizimga kirish");
results.push({ interaction: "Telegram integratsiyasida login talabini ko‘rsatish", ok: telegramDemoGuard });
if (!telegramDemoGuard) failures.push("Telegram integration did not require an authenticated account");
if (process.env.TEST_IDENTITY_RETRY === "1") {
  const correctReason = await page.getByText("Do‘kon ulash uchun tizimga kiring").isVisible()
    && await page.getByText("Backend API hali sozlanmagan").count() === 0;
  results.push({ interaction: "API sozlangan demo’da to‘g‘ri ulanish sababini ko‘rsatish", ok: correctReason });
  if (!correctReason) failures.push("Configured API was mislabeled when login was actually missing");
}

// Exercise the authenticated UI with synthetic API responses. No seller credentials or
// real customer data are used by this test.
console.log("START synthetic authenticated API flow");
try {
await page.evaluate(() => {
  sessionStorage.setItem("sellway_access_token", "smoke-test-token");
  sessionStorage.setItem("sellway_workspace_id", "701");
  sessionStorage.setItem("sellway_workspace_name", "Primary workspace");
  sessionStorage.setItem("sellway_user", JSON.stringify({
    id: 7001,
    name: "Smoke Test Seller",
    email: "smoke.seller@example.test"
  }));
});

const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
await page.route("**/api/auth/me", (route) => route.fulfill(json({
  user: {
    id: 7001,
    name: "Smoke Test Seller",
    email: "smoke.seller@example.test",
    email_verified_at: "2026-01-01T00:00:00Z"
  },
  telegram_verified: true,
  workspaces: [
    { id: 701, name: "Primary workspace", role: "owner" },
    { id: 702, name: "Secondary workspace", role: "admin" }
  ]
})));
await page.route("**/api/plans", (route) => route.fulfill(json({
  currency: "UZS",
  plans: {
    start: { name: "SavdoPilot Start", price_uzs: 100000, history_days: 30, features: { own_shop: true, analytics: false }, limits: { shops: 1, team_members: 2 } },
    growth: { name: "SavdoPilot Growth", price_uzs: 250000, history_days: 90, features: { own_shop: true, analytics: true, ai_analyst: true }, limits: { shops: 3, team_members: 5 } }
  },
  addons: { analytics: { name: "Analytics qo‘shimchasi", price_uzs: 50000 } }
})));
const subscriptionWorkspaceHeaders = [];
await page.route("**/api/subscription", (route) => {
  subscriptionWorkspaceHeaders.push(route.request().headers()["x-workspace-id"] || "");
  return route.fulfill(json({ data: {
    plan_code: "growth",
    plan_name: "SavdoPilot Growth",
    active: true,
    status: "active",
    price_uzs: 250000,
    history_days: 90,
    features: { analytics: true, ai_analyst: true }
  } }));
});
await page.route("**/api/subscription/payment-method", (route) => route.fulfill(json({
  data: {
    configured: true,
    method: "manual_card_transfer",
    currency: "UZS",
    card_number: "8600 0000 0000 0000",
    cardholder: "SMOKE TEST",
    bank: "Smoke Bank",
    instructions: "Synthetic test transfer instructions"
  }
})));
const manualPaymentRequests = [];
await page.route("**/api/subscription/payment-requests", (route) => {
  if (route.request().method() === "POST") {
    manualPaymentRequests.push(JSON.parse(route.request().postData() || "{}"));
    return route.fulfill(json({
      data: {
        id: 90001,
        plan_code: "growth",
        amount_uzs: 250000,
        status: "pending",
        created_at: "2026-12-08T08:00:00Z"
      },
      message: "To‘lov so‘rovi qabul qilindi. Tekshiruv kutilmoqda."
    }));
  }
  return route.fulfill(json({ data: [] }));
});
await page.route("**/api/workspace/members", (route) => route.fulfill(json({
  data: [{ user_id: 7002, name: "Synthetic Team Member", email: "member@example.test", role: "member" }]
})));
await page.route("**/api/auth/telegram/status", (route) => route.fulfill(json({
  verified: true,
  account: { username: "smoke_seller", linked_at: "2026-01-02T10:00:00Z" }
})));
await page.route("**/api/connections", (route) => route.fulfill(json({ data: [] })));
await page.route("**/api/sync-runs", (route) => route.fulfill(json({ data: [] })));
await page.route("**/api/auth/logout", (route) => route.fulfill(json({ message: "Logged out." })));

await page.goto("http://127.0.0.1:4173/dashboard/settings");
await page.getByText("Smoke Test Seller", { exact: true }).first().waitFor({ state: "visible", timeout: 5000 });
await page.getByText("smoke.seller@example.test", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
const profileFromApi = (await page.locator("body").innerText()).includes("smoke.seller@example.test");
results.push({ interaction: "Haqiqiy sessiya profilini API’dan ko‘rsatish", ok: profileFromApi });
if (!profileFromApi) failures.push("Authenticated profile did not render API user data");

await page.getByRole("button", { name: "Do‘konlar" }).click();
await Promise.all([
  page.waitForResponse(response =>
    response.url().endsWith("/api/subscription") && response.request().headers()["x-workspace-id"] === "702" && response.ok(),
    { timeout: 5000 }),
  page.locator("#active-workspace").selectOption("702")
]);
await page.getByText("Faol ish maydoni Secondary workspace ga almashtirildi.", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
const selectedWorkspaceId = await page.evaluate(() => sessionStorage.getItem("sellway_workspace_id"));
const workspaceSwitchWorks = selectedWorkspaceId === "702" && subscriptionWorkspaceHeaders.includes("702");
results.push({ interaction: "Workspace almashishi va API sarlavhasini yangilash", ok: workspaceSwitchWorks });
if (!workspaceSwitchWorks) failures.push("Workspace selection did not update the scoped API request");

await page.getByRole("button", { name: "Jamoa", exact: true }).click();
await page.getByText("Synthetic Team Member", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
const teamFromApi = (await page.locator("body").innerText()).includes("member@example.test");
results.push({ interaction: "Ruxsatli workspace jamoasini API’dan ko‘rsatish", ok: teamFromApi });
if (!teamFromApi) failures.push("Workspace member list did not render API data");

await page.getByRole("button", { name: "Tarif va obuna", exact: true }).click();
await page.getByText("SavdoPilot Growth", { exact: false }).first().waitFor({ state: "visible", timeout: 5000 });
const plansText = await page.locator("body").innerText();
const plansFromApi = plansText.includes("SavdoPilot Growth") && plansText.includes("250") && plansText.includes("Konfiguratsiyadagi narx");
results.push({ interaction: "Tariflar katalogi va amaldagi tarifni API’dan ko‘rsatish", ok: plansFromApi });
if (!plansFromApi) failures.push("Configured plan catalogue did not render API plan pricing");

const paymentCardVisible = (await page.locator("body").innerText()).includes("8600 0000 0000 0000") &&
  (await page.locator("body").innerText()).includes("SMOKE TEST");
results.push({ interaction: "Karta rekvizitlarini himoyalangan API’dan ko‘rsatish", ok: paymentCardVisible });
if (!paymentCardVisible) failures.push("Configured manual card details were not rendered");

await page.getByLabel("Karta egasining ismi").fill("Smoke Sender");
await page.getByLabel("Bank tranzaksiya ID yoki to‘lov izohi").fill("SMOKE-TRANSFER-001");
await page.getByRole("button", { name: "To‘lovni tekshiruvga yuborish" }).click();
await page.getByText("To‘lov so‘rovi qabul qilindi. Tekshiruv kutilmoqda.", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
await page.getByText("#90001", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
const manualPaymentFlowWorks = manualPaymentRequests.length === 1 &&
  manualPaymentRequests[0].plan_code === "growth" &&
  manualPaymentRequests[0].sender_name === "Smoke Sender" &&
  manualPaymentRequests[0].transfer_reference === "SMOKE-TRANSFER-001" &&
  (await page.locator("body").innerText()).includes("Tekshiruvda");
results.push({ interaction: "Kartaga o‘tkazma so‘rovini pending holatda yuborish", ok: manualPaymentFlowWorks });
if (!manualPaymentFlowWorks) failures.push("Manual card payment request did not remain pending after submission");

await page.goto("http://127.0.0.1:4173/dashboard/integrations");
await page.getByText("@smoke_seller", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
const telegramFromApi = (await page.locator("body").innerText()).includes("Hisob bog‘langan");
results.push({ interaction: "Telegram ulangan hisob holatini API’dan ko‘rsatish", ok: telegramFromApi });
if (!telegramFromApi) failures.push("Telegram integration did not show the linked account status");

await page.route("**/api/analytics/overview?*", route => route.fulfill(json({ data: {
  data_status: { product_snapshots: "available" },
  slow_stock_days_threshold: 90,
  slow_stock: [{
    connection_id: 1, product_id: "test", sku_id: "slow-test-01", title: "Sinovdagi sekin SKU",
    quantity_active: 60, quantity_fbs: 33, days_cover: 93, snapshot_date: "2026-01-03"
  }]
} })));
await page.route("**/api/analytics/{stock,products,ai-consent}*", route => route.fulfill(json({ data: [] })));
await page.goto("http://127.0.0.1:4173/dashboard/analytics");
const slowStockRow = page.getByRole("row", { name: /slow-test-01/ });
await slowStockRow.waitFor({ timeout: 5000 });
const slowStockVisible = await slowStockRow.getByRole("cell", { name: "93 kun" }).isVisible()
  && await slowStockRow.getByRole("cell", { name: "60", exact: true }).isVisible()
  && await slowStockRow.getByRole("cell", { name: "33", exact: true }).isVisible();
results.push({ interaction: "Sekin SKU uchun FBO, FBS va taxminiy qamrov", ok: slowStockVisible });
if (!slowStockVisible) failures.push("Slow-stock row did not retain the supplied stock split and coverage");

await page.getByRole("button", { name: "Hisobdan chiqish" }).click();
await page.waitForURL("**/login", { timeout: 5000 });
const logoutClearsSession = await page.evaluate(() =>
  sessionStorage.getItem("sellway_access_token") === null &&
  sessionStorage.getItem("sellway_workspace_id") === null &&
  sessionStorage.getItem("sellway_workspace_name") === null
);
results.push({ interaction: "Chiqishda token va workspace sessiyasini tozalash", ok: logoutClearsSession });
if (!logoutClearsSession) failures.push("Logout did not clear the authenticated browser session");
} catch (error) {
  failures.push("Authenticated synthetic UI flow: " + String(error));
  console.log("AUTHENTICATED FLOW ERROR " + String(error).slice(0, 500));
}

console.log(JSON.stringify({
  tested: results.length,
  passed: results.filter(item => item.ok).length,
  failures,
  results
}, null, 2));
await browser.close();
if (failures.length) process.exitCode = 1;
