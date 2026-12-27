import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { demoOverview } from "../src/sales-period.js";
import { topics } from "../src/seller-rules.js";

const browser = await chromium.launch({ executablePath: process.env.EDGE_PATH });
const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
const app = process.env.TEST_URL || "http://127.0.0.1:4173";
const exceptions = [];
const requests = [];
let checks = 0;
page.setDefaultTimeout(10000);
page.on("pageerror", error => exceptions.push(error.message));
await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
const button = name => page.getByRole("button", { name, exact: true });
const visible = text => page.getByText(text, {exact: false}).first().waitFor();
const goto = async path => {
  await page.goto(app + path, { waitUntil: "domcontentloaded" });
  await page.locator("main h1").first().waitFor();
};
const pass = what => { checks++; console.log("PASS",what); };
try {
  await goto("/");
  await button("7 kun").click();
  const amount = (await page.locator(".demo-total b").innerText()).split(" ")[0];
  await page.getByRole("link", { name:"Demoni sinash" }).click();
  await visible("Xush kelibsiz");
  assert.match(await page.locator(".metric-value").first().innerText(),new RegExp("^"+amount.replace(".","\\.")));
  assert.equal(await page.locator(".period-button").innerText(), "7 kun");
  pass("landing and demo totals match");
  await button("Bo‘lim qidirish").click();
  await page.getByLabel("Bo‘lim nomi").fill("yordamch");
  await page.keyboard.press("Enter");
  await visible("Zaxirani to‘ldirish");
  await page.getByLabel("Zaxira muddati").selectOption("7");
  await visible("11 dona");
  await page.getByLabel("Savolingiz").fill("Пули тайёр буюртмалар");
  await button("Javobni ko‘rish").click();
  await visible("Yechishga tayyor summa");
  pass("route search, Cyrillic questions and stock horizon");
  await page.getByLabel("Savolingiz").fill("30 kunlik zaxira uchun qancha olay?");
  await button("Javobni ko‘rish").click();
  await visible("30 kunlik zaxira uchun taxmin");
  assert.equal(await page.getByLabel("Zaxira muddati").inputValue(), "30");
  await page.getByLabel("Savolingiz").fill("Бугун қанча сотилди?");
  await button("Javobni ko‘rish").click();
  await visible("Hisobotning oxirgi ikki kuni");
  assert.equal(await page.locator(".rule-result li").count(), 2);
  pass("typed planning horizon and daily sales use the report in memory");
  await button("Mavzuni almashtirish").click();
  await page.reload();
  await page.locator(".dark-mode .assistant-layout").waitFor();
  for (const width of [320,360,390,768,980,1024,1440]) {
    await page.setViewportSize({width,height:850});
    assert.equal(await page.evaluate(() => document.body.scrollWidth),width, "overflow at "+width);
  }
  await page.setViewportSize({width:800,height:900});
  await button("Asosiy menyuni ochish").click();
  await button("Moliya").click();
  await page.getByRole("link",{name:"Xarajatlar",exact:true}).click();
  await page.getByRole("heading",{name:"Xarajatlar",level:1}).waitFor();
  await button("Mavzuni almashtirish").click();
  pass("theme persistence, responsive widths and tablet sub-navigation");

  const fixture = demoOverview("30 kun");
  fixture.summary.orders = 371;
  let deny = false;
  let malformed = false;
  await page.route("**/api/**", async route => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({status:204});
    const url = new URL(req.url());
    const params = Object.fromEntries(url.searchParams);
    const resource = url.pathname.split("/").at(-1);
    requests.push({resource,params,method:req.method(),workspace:req.headers()["x-workspace-id"]});
    if (deny) return route.fulfill({status:402,json:{message:"Test plan"}});
    if (resource === "overview") return route.fulfill({ json:{ data:fixture } });
    if (resource === "export") return route.fulfill(malformed
      ? {contentType:"text/html",body:"Loading"}
      : {contentType:"text/csv",body:"title;sku\nDemo;1"});
    if (!["orders","expenses","products"].includes(resource)) return route.abort();
    const pageNumber = Number(params.page || 1);
    const label = resource+"-row-"+pageNumber;
    const meta = {current_page:pageNumber,last_page:2,total:52};
    const rows = [{id:pageNumber,product_title:label,name:label}];
    return route.fulfill({json:resource === "products" ? {data:{...meta,data:rows}} : {data:rows,meta}});
  });
  await page.evaluate(() => {
    sessionStorage.setItem("sellway_workspace_id","97");
    sessionStorage.setItem("sellway_access_token","local-smoke-only");
    sessionStorage.setItem("sellway_telegram_verified","true");
  });
  await goto("/dashboard/ai");
  await visible("371 ta buyurtma");
  const before = requests.length;
  await button("Barcha savollar (" + topics.length + ")").click();
  const chips = await page.locator(".question-list button[aria-pressed]").all();
  assert.equal(chips.length,topics.length);
  for (const chip of chips) {
    await chip.click();
    assert.equal(await page.locator(".rule-result h3").innerText(),await chip.innerText());
  }
  await page.getByLabel("Savolingiz").fill("Foyda qancha?");
  await button("Javobni ko‘rish").click();
  await visible("Uzum hisoblagan sotuvchi foydasi");
  assert.equal(requests.length,before);
  pass("no remote question, consent or inference calls");
  requests.length = 0;
  await goto("/dashboard/analytics");
  await page.locator(".analytics-state.online").first().waitFor();
  assert.deepEqual(requests.map(r => r.resource),["overview"]);
  pass("one overview request for analytics");
  for (const resource of ["products","orders","expenses"]) {
    requests.length = 0;
    await goto("/dashboard/" + (resource === "expenses" ? "finance/expenses" : resource));
    await visible(resource+"-row-1");
    await button("Keyingi").click();
    await visible(resource+"-row-2");
    if (resource !== "expenses") {
      const input = page.getByLabel("Qidiruv",{exact:true});
      await input.pressSequentially("SKU-001",{delay:12});
      await visible(resource+"-row-1");
      const searched = requests.filter(r=>r.resource===resource && r.params.q);
      assert.equal(searched.length,1);
      assert.equal(searched[0].params.page,"1");
    }
    assert.equal(requests.filter(r=>r.resource==="overview").length,1);
    const [download] = await Promise.all([page.waitForEvent("download"),button("CSV eksport").click()]);
    assert.ok(download.suggestedFilename().includes(resource));
    const exported = requests.find(r => r.resource==="export").params;
    assert.equal(exported.type,resource);
    assert.equal(exported.page,undefined);
    if (resource === "expenses") assert.equal(exported.payment_type,"OUTCOME");
    else assert.equal(exported.q,"SKU-001");
    assert.ok(requests.every(r => r.workspace==="97" && r.method==="GET"));
    pass(resource+" pagination, filters and export");
  }
  malformed = true;
  await button("CSV eksport").click();
  await page.getByRole("alert").filter({hasText:"kutilgan hisobotni"}).waitFor();
  pass("failed CSV is visible and can be retried");
  deny = true;
  await goto("/dashboard/ai");
  await visible("Savdo tahlili uchun Analytics tarifi kerak");
  assert.doesNotMatch(await page.locator("main").innerText(), /371 ta buyurtma|Parfyum 50 ml/);
  await button("Do‘konni qanday ulayman?").click();
  await visible("kalit oling");
  pass("no demo or stale data on a denied workspace, FAQ remains usable");
  assert.deepEqual(exceptions,[]);
  console.log(checks + " seller flows passed");
} finally {
  await browser.close();
}
