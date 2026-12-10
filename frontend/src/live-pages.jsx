import React, { useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity, AlertTriangle, ArrowDownToLine, BarChart3, Boxes, Package,
  RefreshCw, TrendingUp, Wallet
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { UIContext } from "./context";
import { analyticsApi } from "./analytics-api";

const DemoDashboardHome = React.lazy(() => import("./pages").then((module) => ({ default: module.DashboardHome })));

const number = (value) => new Intl.NumberFormat("uz-UZ").format(Number(value || 0));
const money = (value) => number(value) + " so‘m";
const dateLabel = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("uz-UZ");
};
const periodRange = (period) => {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - (period === "7 kun" ? 7 : period === "90 kun" ? 90 : 30) + 1);
  const iso = (date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return { from: iso(from), to: iso(to) };
};

function PageHeader({ title, description, action, onAction, busy = false }) {
  return <div className="page-title-row">
    <div className="page-title-copy"><div className="eyebrow">SELLWAY PRO · UZUM SELLER API</div><h1>{title}</h1><p>{description}</p></div>
    {action && <button className="outline-button" onClick={onAction} disabled={busy}><RefreshCw size={15}/>{busy ? "Yuklanmoqda..." : action}</button>}
  </div>;
}

function Kpi({ label, value, hint, icon: Icon = Activity, tone = "blue" }) {
  return <article className="metric-card">
    <div className="metric-top"><span>{label}</span><span className={"metric-icon " + tone}><Icon size={18}/></span></div>
    <div className="metric-value">{value}</div>
    <div className="metric-bottom"><span className="metric-detail">{hint}</span></div>
  </article>;
}

function ConnectionPanel({ error, retry, title = "Haqiqiy ma’lumotlar uchun API ulanishi kerak" }) {
  const missing = analyticsApi.missingSettings();
  return <section className="panel security-note">
    <AlertTriangle size={20}/>
    <div><b>{title}</b><p>{error?.message || "Sellway login sessiyasi, workspace va Analytics tarifi tekshiriladi. Demo qiymatlar real savdo ma’lumoti sifatida ko‘rsatilmaydi."}</p>
      {missing.length > 0 && <small>{missing.join(" · ")}</small>}
      {error?.status === 402 && <small>Joriy tarifda Analytics faollashtirilmagan. Tariflar sahifasidagi shartlarni ko‘ring.</small>}
    </div>
    {retry && <button className="outline-button" onClick={retry}><RefreshCw size={14}/>Qayta urinish</button>}
  </section>;
}

function RecordTable({ columns, rows, emptyText }) {
  return <div className="table-wrap"><table><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={row.id || row.order_id || row.sku_id || index}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row[column.key], row) : (row[column.key] ?? "—")}</td>)}</tr>)}</tbody>
  </table>{rows.length === 0 && <div className="empty-state"><Package size={22}/><b>{emptyText}</b><span>Tanlangan davrda ko‘rsatish uchun yozuv topilmadi.</span></div>}</div>;
}

function StateError({ error, onRetry }) {
  if (!error) return null;
  return <section className="analytics-error panel"><AlertTriangle size={19}/><div><b>{error.status === 401 ? "Sessiya muddati tugagan" : error.status === 402 ? "Analytics tarifi faol emas" : "Ma’lumotlarni yuklab bo‘lmadi"}</b><span>{error.message}</span></div><button className="outline-button" onClick={onRetry}><RefreshCw size={14}/>Qayta urinish</button></section>;
}

const statusLabel = (value) => ({
  TO_WITHDRAW: "Yechilmoqda", WITHDRAWN: "Yechilgan", RETURNED: "Qaytarilgan",
  CREATED: "Yaratilgan", CONFIRMED: "Tasdiqlangan", REFUNDED: "Qaytarilgan",
  CANCELED: "Bekor qilingan", INCOME: "Kirim", OUTCOME: "Chiqim"
}[String(value || "").toUpperCase()] || String(value || "—"));

function StatusTag({ value }) {
  const text = statusLabel(value);
  const tone = /Tasdiq|Yechilgan/i.test(text) ? "green" : /Qaytar|Bekor/i.test(text) ? "red" : "amber";
  return <span className={"status-pill " + tone}><i/>{text}</span>;
}

export function LiveProductsPage() {
  const { period } = useContext(UIContext);
  const [query, setQuery] = useState("");
  const [payload, setPayload] = useState(null);
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState(analyticsApi.isConfigured() ? "loading" : "not_configured");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const range = useMemo(() => periodRange(period), [period]);

  const load = async (signal) => {
    if (!analyticsApi.isConfigured()) { setStatus("not_configured"); return; }
    setStatus("loading"); setError(null);
    try {
      const [productsResult, overviewResult] = await Promise.all([
        analyticsApi.products({ q: query }, signal),
        analyticsApi.overview(range, signal)
      ]);
      setPayload(productsResult);
      setSummary(overviewResult?.data?.summary || {});
      setStatus("ready");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err); setStatus("error");
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [query, range.from, range.to]);

  const rows = payload?.data?.data || [];
  const meta = payload?.data || {};
  const snapshotDate = rows[0]?.snapshot_date || payload?.snapshot_date;

  return <div className="page-stack">
    <PageHeader title="Mahsulotlar" description="Uzum’dan olingan real SKU snapshotlari, narx va qoldiq." action="Yangilash" busy={status === "loading"} onAction={() => load()}/>
    {status === "not_configured" && <ConnectionPanel/>}
    <StateError error={error} onRetry={() => load()}/>
    {status === "ready" && <div className="metric-grid metric-grid">
      <Kpi label="Mahsulotlar" value={number(summary?.products)} hint="Oxirgi Uzum snapshotlari" icon={Package}/>
      <Kpi label="FBO qoldiq" value={number(summary?.active_stock)} hint="Uzum ombori · quantityActive" icon={Boxes} tone="green"/>
      <Kpi label="FBS qoldig‘i" value={number(summary?.fbs_stock)} hint="Sotuvchi ombori · quantityFbs" icon={Boxes} tone="violet"/>
      <Kpi label="Sof foyda" value={money(summary?.seller_profit_uzs)} hint="Tanlangan davr · finance yozuvlari" icon={TrendingUp} tone="amber"/>
    </div>}
    {(mode === "overview" || mode === "expenses") && status === "ready" && <section className="panel finance-breakdown-panel">
      <div className="panel-heading"><div><h2>Xarajatlar tarkibi</h2><p>Tasdiqlangan OUTCOME to‘lovlari bo‘yicha guruhlangan</p></div><span className="analytics-data-tag">API birligi</span></div>
      {expenseBreakdown.length ? <div className="finance-breakdown-list">
        {expenseBreakdown.map((item) => <div className="finance-breakdown-row" key={item.category}>
          <div className="finance-breakdown-label"><b>{item.category}</b><span>{number(item.payment_count)} ta to‘lov</span><strong>{number(item.total_api_units)} API birligi</strong></div>
          <div className="finance-breakdown-track"><i style={{width:(Number(item.total_api_units || 0)/maxExpenseTotal*100)+"%"}}/></div>
        </div>)}
      </div> : <div className="empty-state">Tanlangan davrda tasdiqlangan xarajatlar topilmadi.</div>}
      <small className="management-insight-note">Uzum OpenAPI paymentPrice valyutasini ko‘rsatmaydi. Shu sabab summalar UZS deb belgilanmaydi.</small>
    </section>}
    <section className="panel data-panel">
      <div className="panel-toolbar"><div className="panel-toolbar-title"><h2>Uzum SKU katalogi</h2><span>{number(meta.total ?? rows.length)} ta yozuv</span></div>
        <div className="toolbar-actions"><div className="search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mahsulot yoki SKU qidirish..."/></div>
          <button className="outline-button" onClick={() => analyticsApi.exportCsv("products")} disabled={status !== "ready"}><ArrowDownToLine size={14}/>CSV eksport</button>
        </div>
      </div>
      <RecordTable columns={[
        {key:"product_title",label:"Mahsulot"},{key:"sku_title",label:"SKU"},{key:"category",label:"Kategoriya"},
        {key:"price",label:"Narx (UZS)",render:(v)=>number(v)},
        {key:"purchase_price",label:"Xarid narxi (UZS)",render:(v)=>v == null ? "—" : number(v)},
        {key:"quantity_active",label:"FBO qoldiq",render:(v)=>number(v)},
        {key:"quantity_fbs",label:"FBS qoldiq",render:(v)=>number(v)},
        {key:"average_daily_sales",label:"Kunlik o‘rtacha",render:(v)=>number(v)},
        {key:"turnover",label:"API aylanmasi",render:(v)=>number(v)}
      ]} rows={rows} emptyText={status === "loading" ? "Mahsulotlar yuklanmoqda" : "Mahsulot snapshoti topilmadi"}/>
      <div className="table-footer"><span>Snapshot sanasi: {dateLabel(snapshotDate)} · Sahifa {meta.current_page || 1} / {meta.last_page || 1}</span><span>API taqdim etgan aylanma davri ko‘rsatilmagan.</span></div>
    </section>
  </div>;
}
export function LiveOrdersPage() {
  const { period } = useContext(UIContext);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState(null);
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState(analyticsApi.isConfigured() ? "loading" : "not_configured");
  const [error, setError] = useState(null);
  const range = useMemo(() => periodRange(period), [period]);

  const load = async (signal) => {
    if (!analyticsApi.isConfigured()) { setStatus("not_configured"); return; }
    setStatus("loading"); setError(null);
    try {
      const [ordersResult, overviewResult] = await Promise.all([
        analyticsApi.orders({ ...range, q: query, per_page: 50 }, signal),
        analyticsApi.overview(range, signal)
      ]);
      setResult(ordersResult);
      setSummary(overviewResult?.data?.summary || {});
      setStatus("ready");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err); setStatus("error");
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [query, range.from, range.to]);

  const rows = result?.data || [];
  const meta = result?.meta || {};

  return <div className="page-stack">
    <PageHeader title="Buyurtmalar" description="Uzum finance ma’lumotlaridagi buyurtma pozitsiyalari. Faqat o‘qish rejimi." action="Yangilash" busy={status === "loading"} onAction={() => load()}/>
    {status === "not_configured" && <ConnectionPanel/>}
    <StateError error={error} onRetry={() => load()}/>
    <section className="panel security-note"><Activity size={19}/><div><b>Ma’lumot manbasi haqida</b><p>Bu ro‘yxat Uzum Seller finance order-item yozuvlaridan tuziladi. U yetkazib berish navbati yoki buyurtmani o‘zgartirish endpointi emas; status va miqdorlar faqat manbadan o‘qiladi.</p></div></section>
    {status === "ready" && <div className="metric-grid metric-grid">
      <Kpi label="Buyurtmalar" value={number(summary?.orders)} hint={period + " · tanlangan davr"} icon={Package}/>
      <Kpi label="Sof sotilgan dona" value={number(summary?.sold_units)} hint={number(summary?.returned_units) + " dona qaytgan"} icon={Boxes} tone="green"/>
      <Kpi label="Tushum" value={money(summary?.revenue_uzs)} hint="Seller price × sof miqdor" icon={Wallet} tone="violet"/>
      <Kpi label="Sotuvchi foydasi" value={money(summary?.seller_profit_uzs)} hint="Uzum sellerProfit maydoni" icon={TrendingUp} tone="amber"/>
    </div>}
    {(mode === "overview" || mode === "expenses") && status === "ready" && <section className="panel finance-breakdown-panel">
      <div className="panel-heading"><div><h2>Xarajatlar tarkibi</h2><p>Tasdiqlangan OUTCOME to‘lovlari bo‘yicha guruhlangan</p></div><span className="analytics-data-tag">API birligi</span></div>
      {expenseBreakdown.length ? <div className="finance-breakdown-list">
        {expenseBreakdown.map((item) => <div className="finance-breakdown-row" key={item.category}>
          <div className="finance-breakdown-label"><b>{item.category}</b><span>{number(item.payment_count)} ta to‘lov</span><strong>{number(item.total_api_units)} API birligi</strong></div>
          <div className="finance-breakdown-track"><i style={{width:(Number(item.total_api_units || 0)/maxExpenseTotal*100)+"%"}}/></div>
        </div>)}
      </div> : <div className="empty-state">Tanlangan davrda tasdiqlangan xarajatlar topilmadi.</div>}
      <small className="management-insight-note">Uzum OpenAPI paymentPrice valyutasini ko‘rsatmaydi. Shu sabab summalar UZS deb belgilanmaydi.</small>
    </section>}
    <section className="panel data-panel">
      <div className="panel-toolbar"><div className="panel-toolbar-title"><h2>Finance buyurtma pozitsiyalari</h2><span>{number(meta.total ?? rows.length)} ta yozuv</span></div><div className="toolbar-actions"><div className="search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buyurtma, mahsulot yoki SKU..."/></div><button className="outline-button" onClick={() => analyticsApi.exportCsv("orders", range)} disabled={status !== "ready"}><ArrowDownToLine size={14}/>CSV eksport</button></div></div>
      <RecordTable columns={[
        {key:"order_id",label:"Buyurtma ID"},{key:"product_title",label:"Mahsulot"},{key:"sku",label:"SKU"},
        {key:"event_date",label:"Sana"},{key:"sold_quantity",label:"Sof dona",render:(v)=>number(v)},
        {key:"seller_price_uzs",label:"Sotuvchi narxi",render:(v)=>money(v)},
        {key:"commission_uzs",label:"Komissiya",render:(v)=>money(v)},
        {key:"logistics_uzs",label:"Logistika",render:(v)=>money(v)},
        {key:"seller_profit_uzs",label:"Sotuvchi foydasi",render:(v)=>money(v)},
        {key:"status",label:"API holati",render:(v)=><StatusTag value={v}/>}
      ]} rows={rows} emptyText={status === "loading" ? "Finance yozuvlari yuklanmoqda" : "Tanlangan davrda buyurtma yozuvlari topilmadi"}/>
      <div className="table-footer"><span>{range.from} — {range.to}</span><span>Sahifa {meta.current_page || 1} / {meta.last_page || 1}</span></div>
    </section>
  </div>;
}
export function LiveFinancePage({ mode = "overview" }) {
  const { period } = useContext(UIContext);
  const [payload, setPayload] = useState(null);
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState(analyticsApi.isConfigured() ? "loading" : "not_configured");
  const [error, setError] = useState(null);
  const range = useMemo(() => periodRange(period), [period]);
  const paymentType = mode === "expenses" ? "OUTCOME" : undefined;

  const load = async (signal) => {
    if (!analyticsApi.isConfigured()) { setStatus("not_configured"); return; }
    setStatus("loading"); setError(null);
    try {
      const [paymentResult, overviewResult] = await Promise.all([
        analyticsApi.expenses({ ...range, type: paymentType, per_page: 100 }, signal),
        analyticsApi.overview(range, signal)
      ]);
      setPayload(paymentResult);
      setSummary(overviewResult?.data || {});
      setStatus("ready");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err); setStatus("error");
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [range.from, range.to, paymentType]);

  const rows = payload?.data || [];
  const totals = summary?.finance_expenses || {};
  const expenseBreakdown = summary?.management_insights?.expense_breakdown?.items || [];
  const maxExpenseTotal = Math.max(1, ...expenseBreakdown.map((item) => Number(item.total_api_units || 0)));
  const heading = mode === "expenses" ? "Xarajatlar" : mode === "payouts" ? "Uzum to‘lovlari" : mode === "cashflow" ? "Pul oqimi" : "Moliya";
  const description = mode === "expenses" ? "Uzum finance API qaytargan chiqim yozuvlari." : mode === "payouts" ? "Uzum finance API qaytargan kirim va chiqim to‘lovlari." : mode === "cashflow" ? "Uzum finance to‘lovlari va sotuvchi savdo natijalari." : "Uzum finance ma’lumotlari asosida tushum, foyda va komissiya.";

  return <div className="page-stack">
    <PageHeader title={heading} description={description} action="Yangilash" busy={status === "loading"} onAction={() => load()}/>
    {status === "not_configured" && <ConnectionPanel/>}
    <StateError error={error} onRetry={() => load()}/>
    <section className="panel security-note"><Wallet size={19}/><div><b>To‘lov summasi haqida muhim izoh</b><p>Uzum finance paymentPrice maydoni uchun API sxemasida valyuta birligi aniq ko‘rsatilmagan. Shu sabab bu jadvaldagi to‘lov summalari “API birligi” sifatida beriladi; ularni so‘m deb talqin qilmang. Buyurtma tushumi va sellerProfit alohida UZS qiymatlaridir.</p></div></section>
    {status === "ready" && <div className="metric-grid metric-grid">
      {mode === "overview" ? <>
        <Kpi label="Sof tushum" value={money(summary?.summary?.revenue_uzs)} hint="Finance order yozuvlaridan" icon={TrendingUp}/>
        <Kpi label="Sotuvchi foydasi" value={money(summary?.summary?.seller_profit_uzs)} hint="Uzum sellerProfit" icon={Wallet} tone="green"/>
        <Kpi label="Komissiya" value={money(summary?.summary?.commission_uzs)} hint="Finance order yozuvlari" icon={Activity} tone="violet"/>
        <Kpi label="Logistika" value={money(summary?.summary?.logistics_uzs)} hint="Finance order yozuvlari" icon={Boxes} tone="amber"/>
      </> : <>
        <Kpi label="Tasdiqlangan kirim" value={number(totals.confirmed_income_total)} hint="API birligi · INCOME" icon={TrendingUp}/>
        <Kpi label="Tasdiqlangan chiqim" value={number(totals.confirmed_outcome_total)} hint="API birligi · OUTCOME" icon={Wallet} tone="green"/>
        <Kpi label="Kutilayotgan chiqim" value={number(totals.created_outcome_total)} hint="API birligi · CREATED" icon={Activity} tone="violet"/>
        <Kpi label="To‘lov yozuvlari" value={number(totals.payment_count)} hint={number(totals.confirmed_count) + " tasi tasdiqlangan"} icon={Boxes} tone="amber"/>
      </>}
    </div>}
    {(mode === "overview" || mode === "expenses") && status === "ready" && <section className="panel finance-breakdown-panel">
      <div className="panel-heading"><div><h2>Xarajatlar tarkibi</h2><p>Tasdiqlangan OUTCOME to‘lovlari bo‘yicha guruhlangan</p></div><span className="analytics-data-tag">API birligi</span></div>
      {expenseBreakdown.length ? <div className="finance-breakdown-list">
        {expenseBreakdown.map((item) => <div className="finance-breakdown-row" key={item.category}>
          <div className="finance-breakdown-label"><b>{item.category}</b><span>{number(item.payment_count)} ta to‘lov</span><strong>{number(item.total_api_units)} API birligi</strong></div>
          <div className="finance-breakdown-track"><i style={{width:(Number(item.total_api_units || 0)/maxExpenseTotal*100)+"%"}}/></div>
        </div>)}
      </div> : <div className="empty-state">Tanlangan davrda tasdiqlangan xarajatlar topilmadi.</div>}
      <small className="management-insight-note">Uzum OpenAPI paymentPrice valyutasini ko‘rsatmaydi. Shu sabab summalar UZS deb belgilanmaydi.</small>
    </section>}
    <section className="panel data-panel">
      <div className="panel-toolbar"><div className="panel-toolbar-title"><h2>{mode === "expenses" ? "Chiqimlar" : "Finance to‘lovlari"}</h2><span>{number(payload?.meta?.total ?? rows.length)} ta yozuv</span></div><div className="toolbar-actions"><button className="outline-button" onClick={() => analyticsApi.exportCsv("expenses", range)} disabled={status !== "ready"}><ArrowDownToLine size={14}/>CSV eksport</button></div></div>
      <RecordTable columns={[
        {key:"event_date",label:"Sana"},{key:"name",label:"Nomi"},{key:"source",label:"Manba"},
        {key:"type",label:"Turi",render:(v)=><StatusTag value={v}/>},
        {key:"payment_price",label:"Summa (API birligi)",render:(v)=>number(v)},
        {key:"amount",label:"Miqdor",render:(v)=>number(v)},
        {key:"status",label:"Holat",render:(v)=><StatusTag value={v}/>}
      ]} rows={rows} emptyText={status === "loading" ? "To‘lov yozuvlari yuklanmoqda" : "Uzum finance to‘lovlari topilmadi"}/>
      <div className="table-footer"><span>{range.from} — {range.to}</span><span>Sahifa {payload?.meta?.current_page || 1} / {payload?.meta?.last_page || 1}</span></div>
    </section>
  </div>;
}
export function LiveProfitPage() {
  const { period } = useContext(UIContext);
  const [payload, setPayload] = useState(null);
  const [status, setStatus] = useState(analyticsApi.isConfigured() ? "loading" : "not_configured");
  const [error, setError] = useState(null);
  const range = useMemo(() => periodRange(period), [period]);

  const load = async (signal) => {
    if (!analyticsApi.isConfigured()) { setStatus("not_configured"); return; }
    setStatus("loading"); setError(null);
    try {
      const result = await analyticsApi.overview(range, signal);
      setPayload(result?.data || result);
      setStatus("ready");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err); setStatus("error");
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [range.from, range.to]);

  const summary = payload?.summary || {};
  const products = payload?.top_products || [];
  const fulfillment = payload?.fulfillment || null;
  const management = payload?.management_insights || {};
  const returns = management.returns || {};
  const frozenCapital = management.frozen_capital || {};
  const zeroProfitProducts = management.zero_profit_products || { count: 0, items: [] };
  const returnValueLabel = returns.value_complete && returns.priced_returned_units > 0
    ? money(returns.value_estimate_uzs)
    : "—";
  const averageMargin = summary.revenue_uzs > 0 ? (summary.seller_profit_margin_percent ?? 0) : 0;

  return <div className="page-stack">
    <PageHeader title="Foyda tahlili" description="Uzum finance buyurtmalaridan hisoblangan mahsulot darajasidagi foyda." action="Yangilash" busy={status === "loading"} onAction={() => load()}/>
    {status === "not_configured" && <ConnectionPanel/>}
    <StateError error={error} onRetry={() => load()}/>
    {status === "ready" && <div className="metric-grid profit-insights-kpi-grid">
      <Kpi label="Sotuvchi foydasi" value={money(summary.seller_profit_uzs)} hint="Uzum sellerProfit" icon={TrendingUp}/>
      <Kpi label="O‘rtacha marja" value={number(averageMargin) + "%"} hint="Foyda / sof tushum" icon={Activity} tone="green"/>
      <Kpi label="Xarid tannarxi" value={money(summary.purchase_cost_estimate_uzs)} hint="Uzum purchasePrice maydoni" icon={Wallet} tone="violet"/>
      <Kpi label="Komissiya + logistika" value={money((summary.commission_uzs || 0) + (summary.logistics_uzs || 0))} hint="Finance order yozuvlari" icon={Boxes} tone="amber"/>
      <Kpi label="Qaytarish summasi" value={returnValueLabel} hint={number(returns.returned_units) + " dona qaytgan"} icon={RefreshCw} tone="amber"/>
      <Kpi label="Nol / zararli foyda" value={number(zeroProfitProducts.count)} hint="Sof sotuvda foydasi ≤ 0 SKU" icon={AlertTriangle} tone="red"/>
      <Kpi label="Muzlagan kapital" value={frozenCapital.available ? money(frozenCapital.estimate_uzs) : "—"} hint={frozenCapital.complete ? "Tannarx to‘liq" : number(frozenCapital.missing_cost_stock_skus) + " ta SKU tannarxi yetishmaydi"} icon={Wallet} tone="violet"/>
    </div>}
    {status === "ready" && <section className="panel management-insights-panel">
      <div className="panel-heading"><div><h2>Qaytarishlar va muzlagan kapital</h2><p>Tanlangan davr va so‘nggi ombor snapshoti asosida</p></div></div>
      <div className="management-insights-grid">
        <article className="management-insight-card">
          <b>Qaytarilgan mahsulotlar</b>
          <strong>{number(returns.returned_units)} dona</strong>
          <span>{returnValueLabel === "—" ? "Qaytarish narxi qayta sinxronizatsiyadan so‘ng to‘liq chiqadi" : "Hisobiy qaytarish qiymati: " + returnValueLabel}</span>
          {number(returns.unpriced_returned_units) !== "0" && <small>{number(returns.unpriced_returned_units)} dona narxi aniqlanmagan</small>}
        </article>
        <article className="management-insight-card">
          <b>Muzlagan kapital · FBO</b>
          <strong>{frozenCapital.available ? money(frozenCapital.fbo_estimate_uzs) : "—"}</strong>
          <span>Uzum omboridagi qoldiq × ma’lum tannarx</span>
        </article>
        <article className="management-insight-card">
          <b>Muzlagan kapital · FBS</b>
          <strong>{frozenCapital.available ? money(frozenCapital.fbs_estimate_uzs) : "—"}</strong>
          <span>Sotuvchi omboridagi qoldiq × ma’lum tannarx</span>
        </article>
      </div>
      {frozenCapital.available && !frozenCapital.complete && <div className="management-insight-warning"><AlertTriangle size={15}/> {number(frozenCapital.missing_cost_stock_skus)} ta ombordagi SKU tannarxi topilmadi ({number(frozenCapital.unpriced_stock_units)} dona). Kapital summasi qisman hisoblangan.</div>}
      {frozenCapital.finance_cost_fallback_skus > 0 && <small className="management-insight-note">{number(frozenCapital.finance_cost_fallback_skus)} ta SKU tannarxi mahsulot snapshotida yo‘q edi; oxirgi finance purchasePrice qiymatidan foydalanildi. Bu hisobiy baho.</small>}
    </section>}
    {status === "ready" && <section className="panel data-panel">
      <div className="panel-toolbar"><div className="panel-toolbar-title"><h2>Nol foydali yoki zararli mahsulotlar</h2><span>{number(zeroProfitProducts.count)} ta mahsulot</span></div></div>
      <RecordTable columns={[
        {key:"title",label:"Mahsulot"},
        {key:"sold_units",label:"Sof dona",render:(v)=>number(v)},
        {key:"revenue_uzs",label:"Tushum",render:(v)=>money(v)},
        {key:"seller_profit_uzs",label:"Sotuvchi foydasi",render:(v)=>money(v)},
        {key:"kind",label:"Tashxis",render:(v)=><StatusTag value={v === "loss" ? "Zarar" : "Foyda 0"}/>}
      ]} rows={zeroProfitProducts.items || []} emptyText="Tanlangan davrda foydasi nol yoki manfiy bo‘lgan sotilgan mahsulot aniqlanmadi."/>
    </section>}
    {status === "ready" && <section className="panel data-panel">
      <div className="panel-toolbar"><div className="panel-toolbar-title"><h2>Eng ko‘p qaytarilgan mahsulotlar</h2><span>{number(returns.returned_units)} dona qaytgan</span></div></div>
      <RecordTable columns={[
        {key:"title",label:"Mahsulot"},
        {key:"returned_units",label:"Qaytarilgan dona",render:(v)=>number(v)},
        {key:"value_estimate_uzs",label:"Hisobiy qiymat",render:(v)=>v > 0 ? money(v) : "Narx kutilmoqda"}
      ]} rows={returns.products || []} emptyText="Tanlangan davrda qaytarilgan mahsulot yo‘q."/>
      <div className="table-footer"><span>Qiymat sellPrice × amountReturns asosida hisoblanadi.</span><span>To‘liq summa uchun moliyaviy yozuvlarni yangilang.</span></div>
    </section>}
    {(mode === "overview" || mode === "expenses") && status === "ready" && <section className="panel finance-breakdown-panel">
      <div className="panel-heading"><div><h2>Xarajatlar tarkibi</h2><p>Tasdiqlangan OUTCOME to‘lovlari bo‘yicha guruhlangan</p></div><span className="analytics-data-tag">API birligi</span></div>
      {expenseBreakdown.length ? <div className="finance-breakdown-list">
        {expenseBreakdown.map((item) => <div className="finance-breakdown-row" key={item.category}>
          <div className="finance-breakdown-label"><b>{item.category}</b><span>{number(item.payment_count)} ta to‘lov</span><strong>{number(item.total_api_units)} API birligi</strong></div>
          <div className="finance-breakdown-track"><i style={{width:(Number(item.total_api_units || 0)/maxExpenseTotal*100)+"%"}}/></div>
        </div>)}
      </div> : <div className="empty-state">Tanlangan davrda tasdiqlangan xarajatlar topilmadi.</div>}
      <small className="management-insight-note">Uzum OpenAPI paymentPrice valyutasini ko‘rsatmaydi. Shu sabab summalar UZS deb belgilanmaydi.</small>
    </section>}
    <section className="panel data-panel">
      <div className="panel-toolbar"><div className="panel-toolbar-title"><h2>Mahsulotlar bo‘yicha foyda</h2><span>{products.length} ta mahsulot</span></div><button className="outline-button" onClick={() => analyticsApi.exportCsv("orders", range)} disabled={status !== "ready"}><ArrowDownToLine size={14}/>Buyurtmalar CSV</button></div>
      <RecordTable columns={[
        {key:"title",label:"Mahsulot"},{key:"sold_units",label:"Sof dona",render:(v)=>number(v)},
        {key:"revenue_uzs",label:"Sof tushum",render:(v)=>money(v)},
        {key:"purchase_cost_uzs",label:"Xarid tannarxi",render:(v)=>money(v)},
        {key:"seller_profit_uzs",label:"Sotuvchi foydasi",render:(v)=>money(v)}
      ]} rows={products} emptyText={status === "loading" ? "Foyda ma’lumotlari yuklanmoqda" : "Tanlangan davrda finance buyurtmalari topilmadi"}/>
      <div className="table-footer"><span>{range.from} — {range.to}</span><span>Seller foydasi Uzum API’dagi sellerProfit maydonidan olinadi.</span></div>
    </section>
  </div>;
}

export function LiveDashboardHome() {
  const { period } = useContext(UIContext);
  const [payload, setPayload] = useState(null);
  const [status, setStatus] = useState(analyticsApi.isConfigured() ? "loading" : "demo");
  const [error, setError] = useState(null);
  const range = useMemo(() => periodRange(period), [period]);

  const load = async (signal) => {
    if (!analyticsApi.isConfigured()) { setStatus("demo"); return; }
    setStatus("loading"); setError(null);
    try {
      const result = await analyticsApi.overview(range, signal);
      setPayload(result?.data || result);
      setStatus("ready");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err); setStatus("error");
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [range.from, range.to]);

  if (status === "demo") {
    return <React.Suspense fallback={<div className="empty-state">Demo panel yuklanmoqda...</div>}><DemoDashboardHome/></React.Suspense>;
  }

  const summary = payload?.summary || {};
  const trend = payload?.trend || [];
  const products = payload?.top_products || [];
  const fulfillment = payload?.fulfillment || null;
  const management = payload?.management_insights || {};
  const returns = management.returns || {};
  const frozenCapital = management.frozen_capital || {};
  const zeroProfitProducts = management.zero_profit_products || { count: 0, items: [] };
  const returnValueLabel = returns.value_complete && returns.priced_returned_units > 0
    ? money(returns.value_estimate_uzs)
    : "—";
  const buildLegacyChannelAlerts = (field) => (payload?.stock_alerts || []).map((item) => {
    const stock = Number(item[field] || 0);
    const dailySales = Number(item.average_daily_sales || 0);
    const daysCover = dailySales > 0 ? Math.round((stock / dailySales) * 10) / 10 : null;
    return { ...item, stock, days_cover: daysCover, status: stock === 0 ? "out_of_stock" : daysCover !== null && daysCover <= 7 ? "low_stock" : "healthy" };
  }).filter((item) => item.status !== "healthy");
  const fboAlerts = payload?.stock_alerts_fbo ?? buildLegacyChannelAlerts("quantity_active");
  const fbsAlerts = payload?.stock_alerts_fbs ?? buildLegacyChannelAlerts("quantity_fbs");

  return <div className="page-stack">
    <PageHeader title="Xush kelibsiz, sotuvchi 👋" description="Uzum Seller API’dan olingan tanlangan davr ko‘rsatkichlari." action="Yangilash" busy={status === "loading"} onAction={() => load()}/>
    <StateError error={error} onRetry={() => load()}/>
    {status === "ready" && <div className="metric-grid dashboard-metric-grid">
      <Kpi label="Sof tushum" value={money(summary.revenue_uzs)} hint={number(summary.sold_units) + " dona sof sotuv"} icon={Wallet}/>
      <Kpi label="Sotuvchi foydasi" value={money(summary.seller_profit_uzs)} hint={number(summary.seller_profit_margin_percent) + "% marja" } icon={TrendingUp} tone="green"/>
      <Kpi label="Buyurtmalar" value={number(summary.orders)} hint={number(summary.returned_units) + " dona qaytgan"} icon={Package} tone="violet"/>
      <Kpi label="FBO qoldiq" value={number(summary.active_stock)} hint="Uzum ombori" icon={Boxes} tone="green"/><Kpi label="FBS qoldiq" value={number(summary.fbs_stock)} hint="Sotuvchi ombori" icon={Boxes} tone="violet"/>
    </div>}
    <div className="dashboard-grid-main">
      <section className="panel sales-panel"><div className="panel-heading"><div><h2>Savdo dinamikasi</h2><p>{range.from} — {range.to}</p></div><span className="analytics-data-tag">Uzum finance</span></div>
        {trend.length ? <div className="main-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend}><defs><linearGradient id="liveSalesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5278ed" stopOpacity={0.2}/><stop offset="100%" stopColor="#5278ed" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid stroke="#edf0f5" vertical={false}/><XAxis dataKey="date" tickFormatter={(v)=>String(v).slice(5)} axisLine={false} tickLine={false}/><YAxis tickFormatter={(v)=>Math.round(v/1000000)+"m"} axisLine={false} tickLine={false}/><Tooltip formatter={(v)=>money(v)}/><Area dataKey="revenue_uzs" name="Sof tushum" stroke="#5278ed" fill="url(#liveSalesFill)"/><Area dataKey="seller_profit_uzs" name="Sotuvchi foydasi" stroke="#2ca77a" fill="transparent"/></AreaChart></ResponsiveContainer></div> : <div className="empty-state"><BarChart3 size={22}/><b>Trend ma’lumoti kutilmoqda</b><span>Finance order sync amalga oshgach grafik paydo bo‘ladi.</span></div>}
      </section>
      <section className="panel dashboard-stock-panel">
        <div className="panel-heading"><div><h2>Ombor ogohlantirishlari</h2><p>FBO va FBS qoldiqlari alohida</p></div></div>
        <div className="dashboard-stock-schemes">
          <section className="dashboard-stock-scheme">
            <div className="dashboard-stock-scheme-heading"><b>FBO · Uzum ombori</b><span>{fboAlerts.length} ta xavf</span></div>
            <div className="dashboard-stock-list">
              {fboAlerts.slice(0,3).map((item)=>(
                <div className="dashboard-stock-row" key={"fbo-"+item.product_id+"-"+item.sku_id}>
                  <div className="dashboard-stock-copy"><b title={item.product_title || item.sku_title}>{item.product_title || item.sku_title}</b>
                    <div className="dashboard-stock-metrics"><span><small>FBO qoldiq</small><strong>{number(item.stock)} dona</strong></span><span><small>Kunlik sotuv*</small><strong>{number(item.average_daily_sales)} dona</strong></span></div>
                  </div>
                  <span className={`dashboard-stock-status ${item.status === "out_of_stock" ? "critical" : "warning"}`}><i />{item.status === "out_of_stock" ? "Tugagan" : number(item.days_cover)+" kun"}</span>
                </div>
              ))}
            </div>
            {fboAlerts.length === 0 && <div className="dashboard-stock-empty">FBO bo‘yicha xavf aniqlanmadi.</div>}
          </section>
          <section className="dashboard-stock-scheme">
            <div className="dashboard-stock-scheme-heading"><b>FBS · Sotuvchi ombori</b><span>{fbsAlerts.length} ta xavf</span></div>
            <div className="dashboard-stock-list">
              {fbsAlerts.slice(0,3).map((item)=>(
                <div className="dashboard-stock-row" key={"fbs-"+item.product_id+"-"+item.sku_id}>
                  <div className="dashboard-stock-copy"><b title={item.product_title || item.sku_title}>{item.product_title || item.sku_title}</b>
                    <div className="dashboard-stock-metrics"><span><small>FBS qoldiq</small><strong>{number(item.stock)} dona</strong></span><span><small>Kunlik sotuv*</small><strong>{number(item.average_daily_sales)} dona</strong></span></div>
                  </div>
                  <span className={`dashboard-stock-status ${item.status === "out_of_stock" ? "critical" : "warning"}`}><i />{item.status === "out_of_stock" ? "Tugagan" : number(item.days_cover)+" kun"}</span>
                </div>
              ))}
            </div>
            {fbsAlerts.length === 0 && <div className="dashboard-stock-empty">FBS bo‘yicha xavf aniqlanmadi.</div>}
          </section>
        </div>
        <p className="dashboard-stock-note">* Kunlik sotuv Uzum API bergan umumiy o‘rtacha ko‘rsatkich; kun qamrovi har bir ombor bo‘yicha alohida taxmin qilinadi.</p>
      </section>
    </div>
    <section className="panel fulfillment-panel">
  <div className="panel-heading"><div><h2>Yetkazish va pul holati</h2><p>FBO ta’minoti, FBS buyurtmalari va moliyaviy holatlar</p></div><span className="analytics-data-tag">Uzum Seller API</span></div>
  {!fulfillment && <div className="fulfillment-empty">Bu ko‘rsatkichlar uchun yangi backend versiyasi va yangi sinxronizatsiya kerak.</div>}
  {fulfillment && <div className="fulfillment-grid">
    <article className="fulfillment-card">
      <div className="fulfillment-card-heading"><b>FBO · Uzum omboriga ta’minot</b><span>{fulfillment.fbo?.available ? number(fulfillment.fbo.invoice_count) + " nakladnoy" : "Sinxronlanmagan"}</span></div>
      {fulfillment.fbo?.available ? <>
        <div className="fulfillment-main-metric"><strong>{number(fulfillment.fbo.in_delivery_invoices)}</strong><span>Yetkazilmoqda / qabul kutilmoqda</span></div>
        <div className="fulfillment-stat-row"><span>Qabul qilingan nakladnoy</span><b>{number(fulfillment.fbo.accepted_invoices)}</b></div>
        <div className="fulfillment-stat-row"><span>Bekor qilingan</span><b>{number(fulfillment.fbo.cancelled_invoices)}</b></div>
        <div className="fulfillment-stat-row"><span>Qabul qilingan tovar</span><b>{number(fulfillment.fbo.items_accepted)} / {number(fulfillment.fbo.items_to_stock)} dona</b></div>
        <div className="fulfillment-stat-row"><span>Qabul kutilayotgan tovar</span><b>{number(fulfillment.fbo.items_pending_acceptance)} dona</b></div>
      </> : <div className="fulfillment-empty compact">FBO ta’minot nakladnoylari hali olinmagan. Sinxronizatsiyani bajaring.</div>}
      <small className="fulfillment-footnote">Bu FBO ta’minotining Uzum omboriga qabul qilinish holati; xaridor buyurtmasining yetkazish statusi emas.</small>
    </article>
    <article className="fulfillment-card">
      <div className="fulfillment-card-heading"><b>FBS · Xaridor buyurtmalari</b><span>{fulfillment.fbs?.available ? number(fulfillment.fbs.orders_total) + " buyurtma" : "Sinxronlanmagan"}</span></div>
      {fulfillment.fbs?.available ? <>
        <div className="fulfillment-main-metric"><strong>{number(fulfillment.fbs.delivering)}</strong><span>Yetkazishda</span></div>
        <div className="fulfillment-stat-row"><span>Topshirish / olish punktida</span><b>{number(fulfillment.fbs.at_customer_pickup_point)}</b></div>
        <div className="fulfillment-stat-row"><span>Yetkazilgan</span><b>{number(fulfillment.fbs.delivered)}</b></div>
        <div className="fulfillment-stat-row"><span>Yakunlangan</span><b>{number(fulfillment.fbs.completed)}</b></div>
        <div className="fulfillment-stat-row"><span>Yig‘ilmoqda / topshirishga tayyor</span><b>{number(fulfillment.fbs.packing + fulfillment.fbs.pending_delivery)}</b></div>
        <div className="fulfillment-stat-row"><span>Qaytgan / bekor qilingan</span><b>{number(fulfillment.fbs.returned + fulfillment.fbs.cancelled)}</b></div>
      </> : <div className="fulfillment-empty compact">FBS buyurtmalari hali olinmagan yoki bu do‘konda FBS buyurtmasi yo‘q.</div>}
      <small className="fulfillment-footnote">Olish punktida — Uzum API’dagi DELIVERED_TO_CUSTOMER_DELIVERY_POINT statusi.</small>
    </article>
    <article className="fulfillment-card">
      <div className="fulfillment-card-heading"><b>Pul holati · barcha sxemalar</b><span>{fulfillment.payments?.available ? "Finance" : "Ma’lumot yo‘q"}</span></div>
      {fulfillment.payments?.available ? <>
        <div className="fulfillment-main-metric"><strong>{number(fulfillment.payments.ready_to_withdraw_orders)}</strong><span>Puli yechishga tayyor buyurtma</span></div>
        <div className="fulfillment-stat-row"><span>Tayyor foyda</span><b>{money(fulfillment.payments.ready_to_withdraw_profit_uzs)}</b></div>
        <div className="fulfillment-stat-row"><span>Qayta ishlanmoqda</span><b>{number(fulfillment.payments.processing_orders)} ta · {money(fulfillment.payments.processing_profit_uzs)}</b></div>
        <div className="fulfillment-stat-row"><span>Puli chiqarilgan</span><b>{number(fulfillment.payments.withdrawn_orders)} ta</b></div>
        <div className="fulfillment-stat-row"><span>Chiqarilgan foyda</span><b>{money(fulfillment.payments.withdrawn_profit_uzs)}</b></div>
      </> : <div className="fulfillment-empty compact">Moliyaviy buyurtmalar sinxronlanmagan.</div>}
      <small className="fulfillment-footnote">Uzum finance order-item API sxema maydonini bermaydi. Shu sabab pul ko‘rsatkichlari FBO/FBS bo‘yicha ajratilmaydi, jami ko‘rsatiladi.</small>
    </article>
  </div>}
</section>
    <section className="panel"><div className="panel-heading"><div><h2>Eng daromadli mahsulotlar</h2><p>Tanlangan davrdagi finance order yozuvlari</p></div><Link className="subtle-link" to="/dashboard/finance/profit">Foyda tahlili →</Link></div>
      <RecordTable columns={[{key:"title",label:"Mahsulot"},{key:"sold_units",label:"Sof dona",render:(v)=>number(v)},{key:"revenue_uzs",label:"Tushum",render:(v)=>money(v)},{key:"seller_profit_uzs",label:"Sotuvchi foydasi",render:(v)=>money(v)}]} rows={products.slice(0,8)} emptyText="Top mahsulotlar hali yo‘q"/>
    </section>
  </div>;
}
