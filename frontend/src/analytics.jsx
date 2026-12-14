import React, { useContext, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowDownToLine, BarChart3, Boxes, BrainCircuit,
  LockKeyhole, Package, RefreshCw, Sparkles, Store, TrendingUp
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { UIContext } from "./context";
import { analyticsApi } from "./analytics-api";
import "./analytics.css";

const number = (value) => new Intl.NumberFormat("uz-UZ").format(Number(value || 0));
const money = (value) => number(value) + " so‘m";
const dateString = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
};
const periodDays = (period) => period === "7 kun" ? 7 : period === "90 kun" ? 90 : 30;

function EmptyPanel({ icon: Icon = Boxes, title, detail }) {
  return <div className="analytics-empty"><Icon size={22}/><b>{title}</b><span>{detail}</span></div>;
}
function Kpi({ label, value, hint, icon: Icon, tone = "blue" }) {
  return <article className="metric-card analytics-kpi">
    <div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={18}/></span></div>
    <div className="metric-value">{value}</div>
    <div className="metric-bottom"><span className="metric-detail">{hint}</span></div>
  </article>;
}

export function AnalyticsPage() {
  const { period } = useContext(UIContext);
  const [payload, setPayload] = useState(null);
  const [products, setProducts] = useState([]);
  const [stock, setStock] = useState([]);
  const [status, setStatus] = useState(analyticsApi.isConfigured() ? "loading" : "not_connected");
  const [error, setError] = useState(null);
  const [question, setQuestion] = useState("Oxirgi davrda qaysi mahsulotlar eng ko‘p foyda keltirdi va nimaga e’tibor berishim kerak?");
  const [aiAnswer, setAiAnswer] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiConsent, setAiConsent] = useState(null);
  const [consentAdult, setConsentAdult] = useState(false);
  const [consentNonConfidential, setConsentNonConfidential] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [exporting, setExporting] = useState("");

  const range = useMemo(() => {
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - periodDays(period) + 1);
    return { from: dateString(from), to: dateString(to) };
  }, [period]);

  const load = async (signal) => {
    if (!analyticsApi.isConfigured()) {
      setStatus("not_connected");
      setPayload(null);
      return;
    }
    setStatus("loading");
    setError(null);
    try {
      const [overviewResult, productResult, stockResult] = await Promise.all([
        analyticsApi.overview(range, signal),
        analyticsApi.products({}, signal),
        analyticsApi.stock({}, signal)
      ]);
      setPayload(overviewResult?.data || overviewResult);
      setProducts(productResult?.data?.data || productResult?.data || []);
      setStock(stockResult?.data?.data || stockResult?.data || []);
      try {
        const consentResult = await analyticsApi.aiConsent(signal);
        setAiConsent(consentResult?.data || consentResult);
      } catch (consentError) {
        if (consentError.name !== "AbortError") {
          setAiConsent({ unavailable: true, message: consentError.message, status: consentError.status });
        }
      }
      setStatus("connected");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err);
      setStatus(err.code === "api_not_configured" ? "not_connected" : "error");
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [range.from, range.to]);

  const summary = payload?.summary || {};
  const trend = payload?.trend || [];
  const topProducts = payload?.top_products || [];
  const abcXyz = payload?.abc_xyz || [];
  const abcGroups = ["A", "B", "C"].map((group) => {
    const items = abcXyz.filter((item) => item.abc === group);
    return {
      group,
      count: items.length,
      share: items.reduce((total, item) => total + Number(item.revenue_share_percent || 0), 0),
      revenue: items.reduce((total, item) => total + Number(item.revenue_uzs || 0), 0)
    };
  });
  const categories = payload?.categories || [];
  const buildLegacyChannelAlerts = (field) => (payload?.stock_alerts || []).map((item) => {
    const stock = Number(item[field] || 0);
    const dailySales = Number(item.average_daily_sales || 0);
    const daysCover = dailySales > 0 ? Math.round((stock / dailySales) * 10) / 10 : null;
    return { ...item, stock, days_cover: daysCover, status: stock === 0 ? "out_of_stock" : daysCover !== null && daysCover <= 7 ? "low_stock" : "healthy" };
  }).filter((item) => item.status !== "healthy");
  const stockAlertsFbo = payload?.stock_alerts_fbo ?? buildLegacyChannelAlerts("quantity_active");
  const stockAlertsFbs = payload?.stock_alerts_fbs ?? buildLegacyChannelAlerts("quantity_fbs");
  const slowStock = payload?.slow_stock;
  const slowStockThreshold = payload?.slow_stock_days_threshold ?? 90;
  const marketConnected = payload?.data_status?.market_data === "available";
  const connected = status === "connected";
  const inventoryKnown = connected && payload?.data_status?.product_snapshots === "available";
  const loading = status === "loading";

  const exportData = async (type) => {
    setExporting(type);
    try { await analyticsApi.exportCsv(type, range); }
    catch (err) { setError(err); }
    finally { setExporting(""); }
  };

  const acceptAiConsent = async () => {
    if (!consentAdult || !consentNonConfidential || consentBusy) return;
    setConsentBusy(true);
    try {
      const result = await analyticsApi.acceptAiConsent();
      setAiConsent(result?.data || result);
      setConsentAdult(false);
      setConsentNonConfidential(false);
      setAiAnswer(null);
    } catch (err) {
      setAiAnswer({ answer: err.message, error: true });
    } finally { setConsentBusy(false); }
  };

  const askAi = async (event) => {
    event.preventDefault();
    if (!question.trim()) return;
    if (!aiConsent?.accepted) {
      setAiAnswer({ answer: aiConsent?.unavailable ? (aiConsent.message || "AI Analyst ushbu tarifda faol emas.") : "Avval Google Gemini ma’lumot siyosati bilan tanishib, workspace egasi rozilik berishi kerak.", error: true });
      return;
    }
    setAiLoading(true);
    setAiAnswer(null);
    try {
      const result = await analyticsApi.ask(question.trim(), range);
      setAiAnswer(result?.data || result);
    } catch (err) {
      setError(err);
      setAiAnswer({ answer: err.message, error: true });
    } finally { setAiLoading(false); }
  };

  return <div className="page-stack analytics-page">
    <div className="page-title-row">
      <div className="page-title-copy">
        <div className="eyebrow">SAVDOPILOT · PAID ANALYTICS</div>
        <h1>Analytics markazi</h1>
        <p>Uzum do‘koningiz savdosi, foydasi, SKU samaradorligi va ombor holatini bitta joyda tahlil qiling.</p>
      </div>
      <div className="analytics-header-actions">
        <span className={`analytics-state ${connected ? "online" : "offline"}`}><i/>{connected ? "Uzum ma’lumotlari ulangan" : "API ulanishi kutilmoqda"}</span>
        <button className="outline-button" onClick={() => load()} disabled={loading}><RefreshCw size={15}/>{loading ? "Yuklanmoqda" : "Yangilash"}</button>
      </div>
    </div>

    {status === "not_connected" && <section className="analytics-connect panel">
      <div className="analytics-connect-icon"><LockKeyhole size={22}/></div>
      <div className="analytics-connect-copy">
        <h2>Haqiqiy analytics ma’lumotlari uchun backend ulanishi kerak</h2>
        <p>Interfeys SavdoPilot analytics API’ga tayyor. Demo raqamlar haqiqiy savdo ko‘rsatkichlari sifatida ko‘rsatilmaydi.</p>
        <div className="analytics-requirements">
          <span><b>API manzili</b>VITE_API_BASE_URL</span>
          <span><b>Hisob sessiyasi</b>SavdoPilot login tokeni</span>
          <span><b>Do‘kon maydoni</b>X-Workspace-ID</span>
        </div>
      </div>
      <span className="analytics-connect-badge">Ulanmagan</span>
    </section>}

    {status === "error" && <section className="analytics-error panel">
      <AlertTriangle size={19}/>
      <div><b>{error?.status === 402 ? "Analytics tarifi faol emas" : error?.status === 401 ? "Hisob sessiyasi muddati tugagan" : "Ma’lumotlarni olishda xatolik"}</b><span>{error?.message || "Server bilan aloqa vaqtincha uzildi."}</span></div>
      <button className="outline-button" onClick={() => load()}><RefreshCw size={14}/>Qayta urinish</button>
    </section>}

    <div className="analytics-kpi-grid">
      <Kpi label="Sof tushum" value={connected ? money(summary.revenue_uzs) : "—"} hint={connected ? number(summary.sold_units) + " dona sof sotuv" : "API ulangach ko‘rinadi"} icon={TrendingUp} tone="blue"/>
      <Kpi label="Sotuvchi foydasi" value={connected ? money(summary.seller_profit_uzs) : "—"} hint={connected ? (summary.seller_profit_margin_percent ?? "—") + "% marja" : "Uzum finance yozuvlari"} icon={Activity} tone="green"/>
      <Kpi label="Buyurtmalar" value={connected ? number(summary.orders) : "—"} hint={connected ? number(summary.returned_units) + " dona qaytgan" : "Tanlangan davr"} icon={Package} tone="violet"/>
      <Kpi label="FBO qoldiq" value={connected ? number(summary.active_stock) : "—"} hint="Uzum ombori" icon={Boxes} tone="green"/><Kpi label="FBS qoldiq" value={connected ? number(summary.fbs_stock) : "—"} hint="Sotuvchi ombori" icon={Boxes} tone="violet"/>
    </div>

    <section className="panel analytics-chart-panel">
      <div className="panel-heading"><div><h2>Savdo va foyda dinamikasi</h2><p>{range.from} — {range.to} · {period}</p></div><span className="analytics-data-tag">{connected ? "Uzum finance" : "Ma’lumot kutilmoqda"}</span></div>
      {connected && trend.length > 0 ? <div className="analytics-chart">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <defs><linearGradient id="analyticsRevenue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5379e8" stopOpacity={0.24}/><stop offset="100%" stopColor="#5379e8" stopOpacity={0.02}/></linearGradient></defs>
            <CartesianGrid stroke="#edf0f5" vertical={false}/>
            <XAxis dataKey="date" tickFormatter={(value) => value.slice(5)} axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8793a5"}}/>
            <YAxis tickFormatter={(value) => Math.round(value / 1000000) + "m"} axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8793a5"}}/>
            <Tooltip formatter={(value) => money(value)} labelFormatter={(value) => "Sana: " + value}/>
            <Area type="monotone" dataKey="revenue_uzs" name="Sof tushum" stroke="#5379e8" strokeWidth={2.5} fill="url(#analyticsRevenue)"/>
            <Area type="monotone" dataKey="seller_profit_uzs" name="Sotuvchi foydasi" stroke="#2ca77a" strokeWidth={2} fill="transparent"/>
          </AreaChart>
        </ResponsiveContainer>
      </div> : <EmptyPanel icon={BarChart3} title={loading ? "Grafik yuklanmoqda" : "Savdo tarixi hali ulanmagan"} detail="Uzum sinxronizatsiyasi tayyor bo‘lgach, kunlik tushum va foyda shu yerda chiqadi."/>}
    </section>

    <div className="analytics-two-col">
      <section className="panel">
        <div className="panel-heading"><div><h2>Eng daromadli mahsulotlar</h2><p>SKU bo‘yicha tushum va foyda</p></div><button className="outline-button" onClick={() => exportData("products")} disabled={!connected || !!exporting}><ArrowDownToLine size={14}/>{exporting === "products" ? "Tayyorlanmoqda" : "Excel CSV"}</button></div>
        {connected && topProducts.length ? <div className="analytics-product-list">{topProducts.slice(0,8).map((item,index)=><div className="analytics-product-row" key={item.product_id}><span className="analytics-rank">{index+1}</span><div><b>{item.title || item.product_id}</b><small>{number(item.sold_units)} dona sotilgan</small></div><strong>{money(item.seller_profit_uzs)}</strong></div>)}</div> : <EmptyPanel icon={Package} title="Mahsulotlar ro‘yxati tayyor emas" detail="Ulangan do‘konning real SKU ko‘rsatkichlari shu yerda ko‘rinadi."/>}
      </section>
      <section className="panel">
        <div className="panel-heading"><div><h2>Ombor xavflari</h2><p>FBO va FBS qoldiqlari mustaqil hisoblanadi</p></div><button className="outline-button" onClick={() => exportData("stock")} disabled={!connected || !!exporting}><ArrowDownToLine size={14}/>Eksport</button></div>
        <div className="analytics-stock-schemes">
          <div className="analytics-stock-scheme"><div className="analytics-stock-scheme-heading"><b>FBO · Uzum ombori</b><span>{inventoryKnown ? stockAlertsFbo.length + " ta xavf" : "—"}</span></div>
            {inventoryKnown && stockAlertsFbo.length ? <div className="analytics-stock-list">{stockAlertsFbo.slice(0,6).map((item)=><div className="analytics-stock-row" key={"fbo-"+item.product_id+"-"+item.sku_id}><div><b>{item.product_title || item.sku_title}</b><small>FBO: {number(item.stock)} dona · Kunlik sotuv*: {number(item.average_daily_sales)}</small></div><span className={item.status === "out_of_stock" ? "critical" : "warning"}>{item.status === "out_of_stock" ? "Tugagan" : (item.days_cover ?? "—") + " kun"}</span></div>)}</div> : <div className="analytics-stock-scheme-empty">{inventoryKnown ? "FBO bo‘yicha xavf aniqlanmadi." : "FBO bo‘yicha ombor xavfi hali hisoblanmagan."}</div>}
          </div>
          <div className="analytics-stock-scheme"><div className="analytics-stock-scheme-heading"><b>FBS · Sotuvchi ombori</b><span>{inventoryKnown ? stockAlertsFbs.length + " ta xavf" : "—"}</span></div>
            {inventoryKnown && stockAlertsFbs.length ? <div className="analytics-stock-list">{stockAlertsFbs.slice(0,6).map((item)=><div className="analytics-stock-row" key={"fbs-"+item.product_id+"-"+item.sku_id}><div><b>{item.product_title || item.sku_title}</b><small>FBS: {number(item.stock)} dona · Kunlik sotuv*: {number(item.average_daily_sales)}</small></div><span className={item.status === "out_of_stock" ? "critical" : "warning"}>{item.status === "out_of_stock" ? "Tugagan" : (item.days_cover ?? "—") + " kun"}</span></div>)}</div> : <div className="analytics-stock-scheme-empty">{inventoryKnown ? "FBS bo‘yicha xavf aniqlanmadi." : "FBS bo‘yicha ombor xavfi hali hisoblanmagan."}</div>}
          </div>
        </div>
        <p className="dashboard-stock-note">* Kunlik sotuv Uzum API bergan umumiy o‘rtacha ko‘rsatkich; qamrov har bir ombor qoldig‘i bo‘yicha alohida taxmin qilinadi.</p>
      </section>
    </div>

    <section className="panel">
      <div className="panel-heading"><div><h2>Sekin sotilayotgan qoldiq</h2><p>Uzum bergan sotuv tezligida {slowStockThreshold} kun yoki undan ko‘pga yetishi taxmin qilingan SKU’lar.</p></div></div>
      {inventoryKnown && Array.isArray(slowStock) && slowStock.length ? <div className="table-wrap"><table>
        <thead><tr><th>SKU</th><th>FBO qoldiq</th><th>FBS qoldiq</th><th>Taxminiy qamrov</th><th>Qoldiq sanasi</th></tr></thead>
        <tbody>{slowStock.map(item => <tr key={item.connection_id + ":" + item.product_id + ":" + item.sku_id}>
          <td>{item.title || item.sku_id}<br/><small>{item.sku_id}</small></td><td>{number(item.quantity_active)}</td><td>{number(item.quantity_fbs)}</td>
          <td>{number(item.days_cover)} kun</td><td>{item.snapshot_date}</td>
        </tr>)}</tbody>
      </table></div> : <EmptyPanel title={inventoryKnown && Array.isArray(slowStock) ? "Mezonga mos SKU topilmadi" : "Sekin qoldiq hali hisoblanmagan"}
        detail="Sotuv tezligi noma’lum yoki nol bo‘lgan SKU’lar bu taxminga kirmaydi. Bu yo‘qolgan mahsulotlar ro‘yxati emas."/>}
    </section>

    <div className="analytics-two-col">
      <section className="panel">
        <div className="panel-heading"><div><h2>ABC / XYZ tahlili</h2><p>Daromad va talab barqarorligi bo‘yicha guruhlash</p></div><BarChart3 size={18}/></div>
        {connected && abcXyz.length ? <><div className="analytics-abc-summary">
          {abcGroups.map((item) => <article className={"analytics-abc-card abc-" + item.group.toLowerCase()} key={item.group}>
            <span>{item.group} guruhi</span><strong>{number(item.share.toFixed(1))}%</strong><small>{number(item.count)} ta SKU · {money(item.revenue)}</small>
          </article>)}
        </div>
        <div className="table-wrap"><table><thead><tr><th>Mahsulot</th><th>ABC</th><th>XYZ</th><th>Tushum ulushi</th></tr></thead><tbody>{abcXyz.slice(0,8).map(item=><tr key={item.product_id}><td>{item.title}</td><td><b>{item.abc}</b></td><td>{item.xyz}</td><td>{item.revenue_share_percent}%</td></tr>)}</tbody></table></div></> : <EmptyPanel icon={BarChart3} title="ABC / XYZ ma’lumoti kutilmoqda" detail="Sotuvlar tarixi yig‘ilgach tahlil avtomatik shakllanadi."/>}
      </section>
      <section className="panel">
        <div className="panel-heading"><div><h2>Kategoriya kesimida</h2><p>Mahsulot guruhlari bo‘yicha aylanma</p></div><Store size={18}/></div>
        {connected && categories.length ? <div className="analytics-category-list">{categories.slice(0,8).map(item=><div key={item.category}><span>{item.category}</span><b>{money(item.turnover_uzs)}</b></div>)}</div> : <EmptyPanel icon={Store} title="Kategoriya statistikasi kutilmoqda" detail="Marketplace mahsulot ma’lumotlari kelgach, kategoriyalar bo‘yicha hisoblanadi."/>}
      </section>
    </div>

    <section className="panel analytics-ai-panel">
      <div className="panel-heading"><div><h2><Sparkles size={17}/> AI Analyst</h2><p>Gemini savdo ko‘rsatkichlaringizni izohlab beradi</p></div><span className="analytics-ai-model">Google Gemini</span></div>
      {connected && aiConsent?.notice && !aiConsent.accepted && <div className="analytics-consent">
        <h3>{aiConsent.notice.title}</h3>
        <ul>{(aiConsent.notice.items || []).map((item, index) => <li key={index}>{item}</li>)}</ul>
        <div className="analytics-consent-links">
          {aiConsent.notice.google_terms_url && <a href={aiConsent.notice.google_terms_url} target="_blank" rel="noreferrer">Google Gemini API shartlari</a>}
          {aiConsent.notice.google_pricing_and_data_use_url && <a href={aiConsent.notice.google_pricing_and_data_use_url} target="_blank" rel="noreferrer">Narxlar va ma’lumotlardan foydalanish</a>}
        </div>
        <label className="analytics-consent-check"><input type="checkbox" checked={consentNonConfidential} onChange={(event) => setConsentNonConfidential(event.target.checked)}/> Yuboriladigan savdo ko‘rsatkichlari maxfiy yoki tijoriy sir emasligini tasdiqlayman.</label>
        <label className="analytics-consent-check"><input type="checkbox" checked={consentAdult} onChange={(event) => setConsentAdult(event.target.checked)}/> Men kamida 18 yoshdaman va ushbu xizmatdan biznes maqsadida foydalanaman.</label>
        <button type="button" className="primary-button" disabled={!consentAdult || !consentNonConfidential || consentBusy} onClick={acceptAiConsent}>{consentBusy ? "Rozilik saqlanmoqda" : "Shartlarni qabul qilish"}</button>
        <small>Rozilik faqat shu workspace uchun saqlanadi. Uni keyin sozlamalardan bekor qilish mumkin. Faqat workspace egasi rozilikni tasdiqlay oladi.</small>
      </div>}
      {connected && aiConsent?.unavailable && <small className="analytics-muted">AI Analyst hozir ushbu tarif yoki workspace uchun faol emas: {aiConsent.message}</small>}
      <form onSubmit={askAi}>
        <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={3} placeholder="Masalan: qaysi SKU’ni qayta buyurtma qilishim kerak?"/>
        <button className="primary-button" disabled={!connected || !aiConsent?.accepted || aiLoading || !question.trim()}><BrainCircuit size={16}/>{aiLoading ? "Tahlil qilinmoqda" : "AI’dan tahlil so‘rash"}</button>
      </form>
      {aiAnswer && <div className={`analytics-ai-answer ${aiAnswer.error ? "is-error" : ""}`}><b>{aiAnswer.error ? "AI so‘rovi" : "AI tahlil natijasi"}</b><p>{aiAnswer.answer}</p>{aiAnswer.usage && <small>Oylik limit: {aiAnswer.usage.used}/{aiAnswer.usage.monthly_limit} · Qolgan: {aiAnswer.usage.remaining}</small>}</div>}
      {!connected && <small className="analytics-muted">AI Analyst analytics API va tegishli tarif faol bo‘lgach ishlaydi.</small>}
    </section>

    <section className="panel analytics-market-panel">
      <div><div className="analytics-market-icon"><TrendingUp size={20}/></div><div><h2>Bozor va raqobatchilar tahlili</h2><p>{marketConnected ? "Bozor ma’lumotlari ulangan." : "Raqobatchilar savdosi, SEO reytinglari va kategoriya ma’lumotlari uchun litsenziyalangan manba kerak."}</p></div></div>
      <span className={`analytics-state ${marketConnected ? "online" : "offline"}`}><i/>{marketConnected ? "Ulangan" : "Manba kutilmoqda"}</span>
    </section>
  </div>;
}
