import "./assistant.css";
import React, { useContext, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, ChevronRight, CircleHelp, ClipboardList, Copy, PackageOpen, RefreshCw, Send, Sparkles, Zap } from "lucide-react";
import { UIContext } from "./context";
import { answer, identify, number, priorities, promptFor, replenishment, requestedHorizon, stockHorizons, topics } from "./seller-rules";
import { demoOverview } from "./sales-period";
import { useOverview } from "./use-reports";

const shortcuts = ["sales", "restock", "payout", "best", "delivery", "connect"];

export function DailyBrief({ data }) {
  const [first] = priorities(data);
  return <Link className="daily-brief" to="/dashboard/ai" state={{ topic: first?.topic }}>
    <span className="brief-symbol"><Zap size={19}/></span>
    <span><b>{first ? first.title : "Savdo yordamchisi"}</b><small>{first ? first.detail : "Do‘kon bo‘yicha savol bering yoki qo‘llanmani oching."}</small></span>
    <strong>Yordamchini ochish <ArrowRight size={16}/></strong>
  </Link>;
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState(false);
  return <>
    <button className="outline-button" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied(text); }
      catch { setManual(true); }
    }}>{copied === text ? <Check size={15}/> : <Copy size={15}/>}{copied === text ? "Nusxalandi" : "Nusxa olish"}</button>
    {manual && <textarea aria-label="Nusxa olinadigan matn" readOnly onFocus={e => e.target.select()} value={text}/>}
  </>;
}

export function SellerAssistant({ data, compact = false, demo = false }) {
  const location = useLocation();
  const [question, setQuestion] = useState("");
  const [topic, setTopic] = useState(() => !compact && promptFor(location.state?.topic) ? location.state.topic : "sales");
  const [target, setTarget] = useState(14);
  const [open, setOpen] = useState(false);
  const picks = priorities(data);
  const result = answer(topic, data, target);
  const items = replenishment(data, target);
  const source = demo ? "Demo" : "Uzum Seller";
  const dates = data?.period?.from && data?.period?.to ? data.period.from + " – " + data.period.to : "";
  const report = [source, dates, promptFor(topic), result.text, ...result.lines].filter(Boolean).join("\n");
  const choose = key => { setTopic(key); setQuestion(""); };
  const submit = event => {
    event.preventDefault();
    if (!question.trim()) return;
    const key = identify(question);
    if (key === "restock") {
      const days = requestedHorizon(question);
      if (days !== null && !stockHorizons.includes(days)) return setTopic("horizon");
      if (days) setTarget(days);
    }
    setTopic(key);
  };
  return <div className={"assistant-layout" + (compact ? " compact" : "")}>
    <section className="panel assistant-ask">
      <div className="panel-heading">
        <h2><Sparkles size={18}/> {compact ? "Savdo yordamchisi" : "Do‘kon haqida so‘rang"}</h2>
        <span className="local-tag"><Zap size={13}/> Mahalliy hisob</span>
      </div>
      <form onSubmit={submit}>
        <input value={question} onChange={event => setQuestion(event.target.value)} maxLength={240} aria-label="Savolingiz" placeholder="Masalan, qancha pul yechishga tayyor?"/>
        <button type="submit" className="primary-button" disabled={!question.trim()} aria-label="Javobni ko‘rish"><Send size={17}/></button>
      </form>
      <div className="question-list">
        {(open ? topics.map(([id]) => id) : shortcuts).map(id => <button key={id} aria-pressed={id === topic} onClick={() => choose(id)}>{promptFor(id)}</button>)}
        <button className="show-topics" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Yig‘ish" : "Barcha savollar (" + topics.length + ")"}</button>
      </div>
      <article className="rule-result" aria-live="polite">
        <span>{data ? [source, dates].filter(Boolean).join(" · ") : "SavdoPilot"}</span>
        <h3>{promptFor(topic) || "Yordam"}</h3><p>{result.text}</p>
        {result.lines.length > 0 && <ul>{result.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>}
        <div className="rule-actions">
          {result.path && <Link className="subtle-link" to={result.path}>Bo‘limga o‘tish <ArrowUpRight size={15}/></Link>}
          {promptFor(topic) && <CopyButton text={report}/>}
        </div>
      </article>
      <small>Javob brauzerda hisoblanadi. Savol tashqi AI xizmatiga yuborilmaydi. Parol yoki API kalitini yozmang.</small>
      {compact && <Link to="/dashboard/ai" className="subtle-link">Zaxira rejasini ochish <ArrowRight size={15}/></Link>}
    </section>
    {!compact && <section className="panel assistant-checks">
      <div className="panel-heading"><h2><ClipboardList size={18}/> Bugungi nazorat</h2><b>{picks.length}</b></div>
      {picks.map(item => <button key={item.topic} className={"task-entry " + item.tone} onClick={() => choose(item.topic)}>
        <i/><span><b>{item.title}</b><small>{item.detail}</small></span><ChevronRight size={16}/>
      </button>)}
      {!picks.length && <p>{data ? "Mavjud ma’lumotlarda ustuvor vazifa aniqlanmadi." : "Do‘kon hisoboti kelgach vazifalar avtomatik shakllanadi."}</p>}
      <div className="assist-note"><CircleHelp size={17}/><span>Vazifalar har yangilanishda qayta hisoblanadi. Yordamchi buyurtma bermaydi va pul yechmaydi.</span></div>
    </section>}
    {!compact && <section className="panel replenishment">
      <div className="panel-heading">
        <div><h2><PackageOpen size={19}/> Zaxirani to‘ldirish</h2><p>Jami qoldig‘i 7 kun yoki kamroqqa yetadigan ilk 20 ta SKU</p></div>
        <label>Zaxira muddati <select aria-label="Zaxira muddati" value={target} onChange={event => setTarget(Number(event.target.value))}>
          {stockHorizons.map(days => <option key={days} value={days}>{days} kun</option>)}
        </select></label>
      </div>
      {items?.length ? <><div className="table-wrap"><table>
        <thead><tr>{["Mahsulot", "FBO", "FBS", "Sotuv / kun", "Yetadi", "Yana kerak"].map(title => <th key={title}>{title}</th>)}</tr></thead>
        <tbody>{items.map((row, index) => <tr key={index}>
          <td><b>{row.title}</b><small>{[row.sku_id, row.connection_id && "Ulanish #" + row.connection_id, row.snapshot_date].filter(Boolean).join(" · ")}</small></td>
          <td>{number(row.quantity_active)}</td><td>{number(row.quantity_fbs)}</td><td>{number(row.average_daily_sales)}</td>
          <td>{number(row.coverage)} kun</td><td><strong>{number(row.units)} dona</strong></td>
        </tr>)}</tbody>
      </table></div>
      <div className="rule-actions"><small>Taxminiy ehtiyoj = kunlik sotuv × {target} kun − jami qoldiq. Natija yuqoriga yaxlitlanadi. Xariddan oldin sanani va yo‘ldagi tovarlarni tekshiring.</small>
        <CopyButton text={[source, "Zaxira rejasi · " + target + " kun", ...answer("restock", data, target).lines].join("\n")}/></div></>
        : <p>{answer("restock", data, target).text}</p>}
    </section>}
  </div>;
}

export function AssistantPage() {
  const { isDemo } = useContext(UIContext);
  const { payload, status, error, period, refresh } = useOverview(true);
  const data = useMemo(() => isDemo ? demoOverview(period) : payload, [isDemo, period, payload]);
  return <div className="page-stack">
    <div className="page-title-row">
      <div className="page-title-copy"><div className="eyebrow">SAVDOPILOT · AVTOMATIK TAHLIL</div>
        <h1>Savdo yordamchisi</h1>
        <p>{isDemo ? "Namunaviy ma’lumotlar bilan yordamchini sinab ko‘ring." : "Ochiq sahifada hisobot har 15 daqiqada yangilanadi. Savollar uchun qo‘shimcha so‘rov ketmaydi."}</p>
      </div>
      {!isDemo && <button className="outline-button" onClick={refresh} disabled={status === "loading"}><RefreshCw size={15}/>{status === "loading" ? "Yuklanmoqda…" : "Yangilash"}</button>}
    </div>
    {!isDemo && (error || status === "not_configured") && <div role="alert" className="sample-banner">
      {error?.status === 402 ? "Savdo tahlili uchun Analytics tarifi kerak." : error?.status === 401 ? "Sessiya tugagan. Hisobga qayta kiring." : "Savdo ma’lumotlari olinmadi. Ulanishni tekshiring."} Qo‘llanma savollari ishlaydi.
      {" "}<Link to={error?.status === 401 ? "/login" : error?.status === 402 ? "/dashboard/settings" : "/dashboard/integrations"}>Ochish →</Link>
    </div>}
    <SellerAssistant data={data} demo={isDemo}/>
  </div>;
}
