import test from "node:test";
import assert from "node:assert/strict";
import { answer, identify, priorities, replenishment, requestedHorizon, topics } from "../src/seller-rules.js";
import { periodRange, demoOverview } from "../src/sales-period.js";
import { withDeadline } from "../src/request-deadline.js";

test("all suggested questions are recognized as typed text and return an answer", () => {
  const demo = demoOverview("30 kun");
  for (const [key, question] of topics) {
    assert.equal(identify(question), key, question);
    assert.ok(answer(key, demo).text.length);
  }
});

test("Uzbek in both scripts and common seller phrases", () => {
  for (const [query, result] of [
    ["Фойдам қанча?", "profit"], ["Қанча қайтган?", "returns"], ["FBO қолдиғи", "stock"],
    ["Pulini yechish mumkinmi?", "payout"], ["Puli chiqqan buyurtmalar", "payout"],
    ["Қанча маблағ ечиш мумкин?", "payout"], ["Nechta FBS buyurtma bor?", "delivery"],
    ["Кеча қанча сотилди?", "daily"], ["bugungi foydam qancha?", "daily"],
    ["qaysi mahsulot ko‘proq sotilgan?", "bestseller"],
    ["Топшириш пунктида нечта буюртма бор?", "delivery"], ["Qayta buyurtma berish", "restock"],
    ["остатки на складе", "stock"], ["bozor narxi qancha", "unsupported"],
    ["telegram botga xabar jo‘nat", null], ["   ", null]
  ]) assert.equal(identify(query), result, query);
});

test("daily answers never substitute a period total or an older day for an absent date", () => {
  const data = demoOverview("30 kun");
  const day = data.trend.at(-1);
  const result = answer("daily",data);
  assert.match(result.lines[0],new RegExp(day.orders + " ta buyurtma, " + day.units + " dona"));
  assert.match(result.lines[1],/2026-12-03/);
  data.trend.pop();
  assert.match(answer("daily",data).lines[0],/yozuv kelmagan/);
  data.period.to = "2027-01-01";
  assert.match(answer("daily",data).lines[1],/2026-12-31/);
});

test("unit leaders differ from profit leaders and typed horizons use both scripts", () => {
  const data = demoOverview("7 kun");
  assert.match(answer("bestseller",data).lines[0],/Charm sumka/);
  data.abc_xyz = [{title:"A", sold_units:10},{title:"B", sold_units:90}];
  assert.match(answer("bestseller",data).lines[0],/B · 90 dona/);
  assert.equal(requestedHorizon("21 кунга қанча олай?"),21);
  assert.equal(requestedHorizon("30 kunlik zaxira"),30);
  assert.equal(requestedHorizon("7 dona qoldi"),null);
  assert.equal(requestedHorizon("17 kunlik zaxira"),17);
});

test("the combined rate is applied once per SKU and warehouse dates are preserved", () => {
  const data = {
    data_status:{product_snapshots:"available"},
    stock_alerts:[
      {sku_id:"z", stock:6, quantity_active:4, quantity_fbs:2, average_daily_sales:"1.250"},
      {sku_id:"a", stock:0, average_daily_sales:0.5},
      {sku_id:"unknown", stock:null, average_daily_sales:1},
      {stock:8, average_daily_sales:0}
    ],
    stock_alerts_fbo:[{stock:4, average_daily_sales:1.25}],
    stock_alerts_fbs:[{stock:2, average_daily_sales:1.25}]
  };
  assert.deepEqual(replenishment(data).map(row => [row.sku_id,row.units]), [["a",7],["z",12]]);
  assert.deepEqual(replenishment(data,7).map(row => row.units), [4,3]);
  assert.equal(priorities(data)[0].title, "a");
  assert.equal(replenishment(data,30)[1].units,32);
});

test("a missing source never becomes a zero, including after sign out", () => {
  const empty = {data_status:{product_snapshots:"awaiting_sync",finance_orders:"awaiting_sync"}, summary:{orders:0}};
  for (const topic of ["restock","loss","stock","sales","payout","orders","capital","returns","delivery"]) {
    assert.match(answer(topic,empty).text,/yetarli/);
  }
  assert.deepEqual(priorities(empty),[]);
  assert.equal(replenishment(empty),null);
  assert.match(answer("connect",null).text,/Uzum Seller/);
  assert.match(answer("orders",{data_status:{finance_orders:"available"},summary:{orders:0,sold_units:0}}).text,/0 ta/);
  assert.match(answer("margin",{data_status:{finance_orders:"available"},summary:{seller_profit_margin_percent:null}}).text,/yetarli/);
});

test("profit ranking, partial costs and payment scope match their actual sources", () => {
  const data = demoOverview("7 kun");
  assert.match(answer("best", data).lines[0],/Sport krossovka/);
  assert.equal(data.top_products[0].title,"Charm sumka Classic");
  assert.match(answer("capital", data).text,/qisman/);
  assert.match(answer("payout", data).text,/ajratmaydi/);
  data.fulfillment.fbo.items_pending_acceptance = null;
  assert.match(answer("delivery",data).lines[1],/— dona/);
  assert.match(answer("delivery",data).lines[0],/punktida 8/);
});

test("reporting periods respect local midnight, and demo totals use the displayed series", () => {
  const date = new Date("2026-12-31T19:01:00Z");
  assert.deepEqual(periodRange("7 kun", date), {from:"2026-12-26",to:"2027-01-01"});
  assert.equal(periodRange("7 kun",date,"UTC").to,"2026-12-31");
  for(const days of [7,30,90]){
    const data = demoOverview(days + " kun");
    assert.equal(data.trend.length,days);
    assert.equal(data.previous.length,days);
    assert.equal(data.trend.reduce((sum,row) => sum + row.revenue_uzs,0),data.summary.revenue_uzs);
    assert.equal(data.trend[0].date,data.period.from);
  }
});

test("a slow read ends while caller cancellation and normal results stay distinct", async () => {
  const pending = signal => new Promise((resolve,reject) => signal.addEventListener("abort",()=>reject(signal.reason)));
  await assert.rejects(withDeadline(undefined,pending,10),/kechikdi/);
  const controller = new AbortController();
  const request = withDeadline(controller.signal,pending);
  controller.abort();
  await assert.rejects(request,{name:"AbortError"});
  assert.equal(await withDeadline(undefined,async () => 42),42);
});
