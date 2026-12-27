import { demoOverview } from "./sales-period";
import { DailyBrief } from "./seller-assistant";
import { number } from "./seller-rules";
import React, { useMemo, useState, useContext, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Bell,
  Boxes, Check, CheckCircle2, ChevronDown, Clock3, Download, ExternalLink,
  FileBarChart, FileText, Filter, HelpCircle, MessageCircle, Package,
  Plus, RefreshCw, Search, Send, ShieldAlert, ShoppingBag, Sparkles,
  TrendingDown, TrendingUp, Users, Wallet, X, Zap
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart,
  Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { chatThreads, pageConfigs } from "./data";
import { UIContext } from "./context";
import { marketplaceApi } from "./marketplace-api";
import { TelegramIntegrationCard } from "./telegram-integration.jsx";

function PageTitle({ title, description, action, onAction, icon: Icon = Activity, eyebrow }) {
  return <div className="page-title-row">
    <div className="page-title-copy">
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {action && <button className="primary-button" onClick={onAction || (() => window.dispatchEvent(new CustomEvent("sellway:toast",{detail:action+" oynasi tayyorlanmoqda"})))}><Plus size={17}/>{action}</button>}
  </div>;
}

function MetricCard({ label, value, change, icon: Icon = Activity, tone = "blue", detail }) {
  const positive = !String(change || "").startsWith("−") && !String(change || "").startsWith("-");
  return <div className="metric-card">
    <div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={18}/></span></div>
    <div className="metric-value">{value}</div>
    <div className="metric-bottom">
      {change && <span className={`metric-change ${positive ? "positive" : "negative"}`}>{positive ? <TrendingUp size={13}/> : <TrendingDown size={13}/>} {change}</span>}
      {detail && <span className="metric-detail">{detail}</span>}
    </div>
  </div>;
}

function Status({ value }) {
  const text = String(value || "");
  const tone = /faol|tasdiq|qabul|javob berilgan|bajarildi|yashil|yetkazildi/i.test(text) ? "green" :
    /tugagan|zarar|bekor|javobsiz|tafovut|kritik/i.test(text) ? "red" :
    /kam qoldi|yig‘ilmoqda|jarayonda/i.test(text) ? "amber" :
    /yangi|jarayon|reja|qoralama|yig‘ilmoqda/i.test(text) ? "amber" : "neutral";
  return <span className={`status-pill ${tone}`}><i/>{text}</span>;
}

export function DashboardHome() {
  const { period } = useContext(UIContext);
  const data = useMemo(() => demoOverview(period), [period]);
  const { summary, previousSummary } = data;
  const delta = key => {
    const change = (summary[key] / previousSummary[key] - 1) * 100;
    return (change >= 0 ? "+" : "") + number(change) + "%";
  };
  const millions = value => number(value / 1000000) + " mln";
  const metrics = [
    {label:"Jami tushum", value:millions(summary.revenue_uzs), change:delta("revenue_uzs"), detail:"Oldingi davrga nisbatan", icon:Wallet, tone:"blue"},
    {label:"Sotuvchi foydasi", value:millions(summary.seller_profit_uzs), change:delta("seller_profit_uzs"), detail:"Oldingi davrga nisbatan", icon:TrendingUp, tone:"green"},
    {label:"Buyurtmalar", value:number(summary.orders), change:delta("orders"), detail:number(summary.sold_units) + " dona sotilgan", icon:ShoppingBag, tone:"violet"},
    {label:"Marja", value:number(summary.seller_profit_margin_percent)+"%", detail:"Foyda / tushum", icon:Activity, tone:"amber"}
  ];
  const [chartMode,setChartMode] = useState("Tushum");
  const field = {Tushum:"revenue_uzs",Foyda:"seller_profit_uzs",Sotuv:"units"}[chartMode];
  const series = data.trend.map((day, i) => ({
    day: day.date.slice(8) + "." + day.date.slice(5,7),
    current: day[field], previous: data.previous[i][field]
  }));
  return <div className="page-stack">
    <PageTitle eyebrow="UMUMIY KO‘RINISH" title="Xush kelibsiz, sotuvchi" description={data.period.from + " — " + data.period.to + " · Demo do‘kon"}/>
    <DailyBrief data={data}/>
    <div className="metric-grid">{metrics.map(m => <MetricCard key={m.label} {...m}/>)}</div>
    <div className="dashboard-grid-main">
      <section className="panel sales-panel">
        <div className="panel-heading"><div><h2>Savdo dinamikasi</h2><p>{period} · {field === "units" ? "dona" : "mln so‘m"}</p></div>
          <div className="segmented">{["Tushum","Foyda","Sotuv"].map(mode => <button key={mode} aria-pressed={chartMode === mode} className={chartMode === mode ? "active" : ""} onClick={() => setChartMode(mode)}>{mode}</button>)}</div>
        </div>
        <div className="chart-legend"><span><i className="legend-dot blue-dot"/>{chartMode}</span><span><i className="legend-dot green-dot"/>Oldingi davr</span></div>
        <div className="main-chart"><ResponsiveContainer width="100%" height="100%">
          <AreaChart data={series} margin={{top:8,right:8,bottom:0,left:-16}}>
            <defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0a9d87" stopOpacity={0.26}/><stop offset="100%" stopColor="#0a9d87" stopOpacity={0.01}/></linearGradient></defs>
            <CartesianGrid stroke="var(--border)" vertical={false} strokeDasharray="4 4"/>
            <XAxis dataKey="day" minTickGap={22} axisLine={false} tickLine={false} tick={{fontSize:11,fill:"var(--muted)"}}/>
            <YAxis tickFormatter={value => field === "units" ? number(value) : number(value / 1e6)} axisLine={false} tickLine={false} tick={{fontSize:11,fill:"var(--muted)"}}/>
            <Tooltip contentStyle={{background:"var(--surface)",borderColor:"var(--border)",borderRadius:12,fontSize:12}} formatter={value => number(value) + (field === "units" ? " dona" : " so‘m")}/>
            <Area dataKey="previous" name="Oldingi davr" stroke="#dca13c" strokeDasharray="4 5" strokeWidth={2} fill="none" isAnimationActive={false}/>
            <Area dataKey="current" name={chartMode} stroke="#0b9b86" strokeWidth={2.5} fill="url(#salesFill)" isAnimationActive={false}/>
          </AreaChart>
        </ResponsiveContainer></div>
      </section>
      <section className="panel source-panel">
        <div className="panel-heading"><div><h2>Sotuv kanallari</h2><p>Buyurtmalar taqsimoti</p></div><Link to="/dashboard/orders" className="icon-button" aria-label="Buyurtmalarni ochish"><ArrowUpRight size={17}/></Link></div>
        <div className="donut-wrap"><div className="donut-chart-css"/><div className="donut-center"><strong>{number(summary.orders)}</strong><span>buyurtma</span></div></div>
        <div className="channel-legend">{[["FBO","72,8%","blue"],["FBS","21,5%","green"],["DBS","5,7%","amber"]].map(([n,v,c])=><div key={n}><span><i className={c}/>{n}</span><b>{v}</b></div>)}</div>
      </section>
    </div>
    <div className="dashboard-grid-lower">
      <section className="panel">
        <div className="panel-heading"><div><h2>Tushum bo‘yicha yetakchilar</h2><p>{period} · mln so‘m</p></div><Link className="subtle-link" to="/dashboard/products">Barchasi <ArrowRight size={14}/></Link></div>
        <div className="top-products">{data.top_products.map((item,i) => <div className="top-product" key={item.title}>
          <span className="product-thumb">{item.title.slice(0,2).toUpperCase()}</span>
          <div className="top-product-main"><strong>{item.title}</strong><small>{number(item.sold_units)} dona</small></div>
          <b>{millions(item.revenue_uzs)}</b><span className="rank">{i+1}</span>
        </div>)}</div>
      </section>
      <section className="panel alerts-panel">
        <div className="panel-heading"><div><h2>E’tibor talab qiladi</h2><p>Bugungi nazorat ro‘yxati</p></div><span className="alert-count">4</span></div>
        {[
          [ShieldAlert,"Tugagan qoldiq","1 ta SKU · zaxira rejasini ko‘ring","red","/dashboard/ai"],
          [Boxes,"Kam qolgan mahsulot","2 ta SKU · 7 kun yoki kamroq","amber","/dashboard/products"],
          [Wallet,"Tannarx kiritilmagan","1 ta SKU · tannarxni tekshiring","violet","/dashboard/products"],
          [MessageCircle,"Javobsiz sharhlar","5 ta sharh · mijoz kutmoqda","blue","/dashboard/reviews"]
        ].map(([Icon,title,desc,tone,to])=><Link to={to} className="alert-row" key={title}><span className={`alert-icon ${tone}`}><Icon size={17}/></span><span><b>{title}</b><small>{desc}</small></span><ChevronDown className="alert-arrow" size={16}/></Link>)}
      </section>
    </div>
    <section className="panel recent-orders">
      <div className="panel-heading"><div><h2>So‘nggi buyurtmalar</h2><p>Demo do‘kon faoliyati</p></div><Link to="/dashboard/orders" className="subtle-link">Barcha buyurtmalar <ArrowRight size={14}/></Link></div>
      <div className="table-wrap"><table><thead><tr><th>Buyurtma</th><th>Mahsulot</th><th>Model</th><th>Sana</th><th>Summa</th><th>Holat</th></tr></thead><tbody>{[
        ["#UZ-10482","Charm sumka Classic","FBS","Bugun, 14:32","349 000","Yig‘ilmoqda"],
        ["#UZ-10481","Sport krossovka Air","FBO","Bugun, 13:58","529 000","Yangi"],
        ["#UZ-10480","Smart Watch Pro","DBS","Bugun, 12:41","899 000","Yetkazildi"]
      ].map(row=><tr key={row[0]}><td className="table-strong">{row[0]}</td><td>{row[1]}</td><td><span className="type-tag">{row[2]}</span></td><td>{row[3]}</td><td className="table-strong">{row[4]}</td><td><Status value={row[5]}/></td></tr>)}</tbody></table></div>
    </section>
  </div>;
}

export function DataPage({config}) {
  const { period, notify } = useContext(UIContext);
  const [tab,setTab] = useState(config.tabs?.[0] || "Barchasi");
  const [search,setSearch] = useState("");
  const [modal,setModal] = useState(false);
  const [filterOpen,setFilterOpen] = useState(false);
  const [selected,setSelected] = useState([]);
  const [rows,setRows] = useState(() => config.rows || []);
  const filtered = useMemo(()=>rows.filter((row)=>Object.values(row).join(" ").toLowerCase().includes(search.toLowerCase())).filter((row)=>{
    const status=String(row.status||"").toLowerCase();
    if (["Barchasi","All"].includes(tab)) return true;
    if (["FBO","FBS","DBS"].includes(tab)) return String(row.type||"").toUpperCase()===tab;
    if (tab==="Kam qoldi") return /kam qoldi|tugagan/i.test(status);
    if (tab==="Tannarxsiz") return /tannarxsiz/i.test(status);
    if (tab==="Zarar") return /zarar/i.test(status);
    if (tab==="Javobsiz") return /javobsiz/i.test(status);
    if (tab==="Tafovut"||tab==="Tafovutlar") return /tafovut/i.test(status);
    if (tab==="Yangi") return /yangi/i.test(status);
    if (tab==="Yig‘ilmoqda") return /yig‘ilmoqda|jarayon/i.test(status);
    if (tab==="Faol") return /faol/i.test(status);
    return true;
  }),[rows,search,tab]);
  const actionTitle = config.action;
  const handleMainAction = () => {
    if (/yang|yarat|qo‘sh|kirit|operatsiya|vazifa/i.test(actionTitle)) setModal(true);
    else notify(actionTitle+" bajarildi (demo rejimi)");
  };
  return <div className="page-stack">
    <PageTitle title={config.title} description={config.description} action={config.action} onAction={handleMainAction}/>
    {config.metrics?.length>0 && <div className="metric-grid">{config.metrics.map(([label,value,change],i)=><MetricCard key={label} label={label} value={value} change={change} icon={[Activity,Wallet,Boxes,TrendingUp][i%4]} tone={["blue","green","violet","amber"][i%4]}/>)}</div>}
    {config.tabs?.length>0 && <div className="tab-bar">{config.tabs.map((item)=><button key={item} className={tab===item?"active":""} onClick={()=>setTab(item)}>{item}</button>)}</div>}
    <section className="panel data-panel">
      <div className="panel-toolbar"><div className="panel-toolbar-title"><h2>{config.title} ro‘yxati</h2><span>{filtered.length} ta yozuv</span></div><div className="toolbar-actions"><div className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Qidirish..."/></div><div className="filter-wrap"><button className={`outline-button ${filterOpen?"selected":""}`} onClick={()=>setFilterOpen(!filterOpen)}><Filter size={15}/>Filtr</button>{filterOpen&&<div className="filter-popover"><strong>Holat bo‘yicha filtr</strong>{["Barchasi","Faol","Yangi","Kam qoldi","Tafovut","Javobsiz"].map(v=><button key={v} onClick={()=>{setTab(v);setFilterOpen(false);}}>{v}</button>)}</div>}</div><button className="outline-button hide-mobile" onClick={()=>notify("Demo eksport fayli tayyorlandi")}><Download size={15}/>Eksport</button></div></div>
      {config.columns?.length>0 ? <div className="table-wrap"><table><thead><tr><th className="check-col"><input type="checkbox" aria-label="Hammasini tanlash" checked={filtered.length>0&&selected.length===filtered.length} onChange={e=>setSelected(e.target.checked?filtered.map((_,i)=>i):[])}/></th>{config.columns.map(c=><th key={c.key}>{c.label}</th>)}<th/></tr></thead><tbody>{filtered.map((row,index)=><tr key={row.id||row.sku||row.name||row.title||index}><td><input type="checkbox" checked={selected.includes(index)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,index]:prev.filter(x=>x!==index))}/></td>{config.columns.map(c=><td key={c.key}>{c.key==="status"||c.key==="result"?<Status value={row[c.key]}/>:c.key==="rating"?<span className="rating-value">{row[c.key]}</span>:c.key==="name"||c.key==="title"||c.key==="id"?<b className="table-strong">{row[c.key]}</b>:row[c.key]}</td>)}<td><button className="row-more" onClick={()=>notify("Yozuv tafsiloti demo rejimida")} aria-label="Tafsilotlar">···</button></td></tr>)}</tbody></table>{filtered.length===0&&<div className="empty-state"><Search size={22}/><b>Natija topilmadi</b><span>Qidiruv so‘zini o‘zgartiring.</span></div>}</div> : <div className="empty-state"><Boxes size={24}/><b>Ma’lumotlar tayyorlanmoqda</b><span>Bu modulning ko‘rsatkichlari demo rejimida.</span></div>}
      <div className="table-footer"><span>{filtered.length} tadan 1–{filtered.length} ko‘rsatilmoqda</span><div><button disabled>Oldingi</button><button className="page-number">1</button><button disabled>Keyingi</button></div></div>
    </section>
    {config.title==="Mahsulotlar"&&<section className="panel info-panel"><div className="info-icon"><Zap size={19}/></div><div><b>Foyda hisobini to‘liq qiling</b><p>Tannarxi ko‘rsatilmagan SKU’larda sof foyda va marja to‘liq hisoblanmaydi.</p></div><button className="secondary-button" onClick={()=>notify("Tannarx to‘ldirish rejimi demo")}>Tannarx kiritish</button></section>}
    {modal&&<Modal title={actionTitle} onClose={()=>setModal(false)}><CreateRecordForm title={actionTitle} onCancel={()=>setModal(false)} onSave={(value)=>{setRows(prev=>[{...Object.fromEntries((config.columns||[]).map(c=>[c.key,"—"])),...value,status:"Yangi"},...prev]);setModal(false);notify("Yangi yozuv demo ro‘yxatiga qo‘shildi");}} columns={config.columns||[]}/></Modal>}
  </div>;
}

function CreateRecordForm({title,onCancel,onSave,columns}) {
  const [values,setValues]=useState({});
  const firstFields=columns.slice(0,Math.min(4,columns.length)).filter(c=>!["status","result"].includes(c.key));
  return <form className="record-form" onSubmit={e=>{e.preventDefault();onSave(values);}}>
    {firstFields.map(field=><label key={field.key}>{field.label}<input value={values[field.key]||""} onChange={e=>setValues({...values,[field.key]:e.target.value})} placeholder={field.label+" kiriting"} required/></label>)}
    <div className="modal-actions"><button type="button" className="secondary-button" onClick={onCancel}>Bekor qilish</button><button className="primary-button" type="submit"><Check size={16}/>Saqlash</button></div>
    <small className="form-hint">{title} faqat ushbu demo nusxaning lokal holatida qo‘shiladi.</small>
  </form>;
}

function Modal({title,onClose,children}) {
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal-card"><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose}><X size={18}/></button></div>{children}</div></div>;
}

export function ChatPage() {
  const {notify}=useContext(UIContext);
  const [active,setActive]=useState(chatThreads[0].id);
  const [threads,setThreads]=useState(() => chatThreads);
  const [message,setMessage]=useState("");
  const current=threads.find(t=>t.id===active)||threads[0];
  const send=()=>{if(!message.trim())return;setThreads(prev=>prev.map(t=>t.id===active?{...t,messages:[...t.messages,{from:"me",text:message.trim()}],unread:false}:t));setMessage("");};
  return <div className="page-stack">
    <PageTitle title="Xaridor chatlari" description="Xaridorlar bilan yozishmalarni bitta joyda boshqaring." action="Uzum’dan yangilash" onAction={()=>notify("Demo chatlar yangilandi")}/>
    <div className="chat-layout panel">
      <aside className="chat-list"><div className="chat-list-head"><strong>Dialoglar</strong><span>3 ta</span></div><div className="chat-filters"><button className="active">Barchasi</button><button>Javobsiz</button></div>
        {threads.map(thread=><button key={thread.id} className={`chat-thread ${active===thread.id?"active":""}`} onClick={()=>{setActive(thread.id);setThreads(prev=>prev.map(t=>t.id===thread.id?{...t,unread:false}:t));}}><span className="chat-avatar">{thread.name.split(" ")[1]?.slice(0,2)||"X"}</span><span className="chat-thread-main"><b>{thread.name}</b><small>{thread.product}</small><em>{thread.messages.at(-1)?.text}</em></span><span className="chat-thread-meta"><small>{thread.time}</small>{thread.unread&&<i/>}</span></button>)}
      </aside>
      <section className="chat-conversation"><div className="conversation-head"><span className="chat-avatar"> {current.name.split(" ")[1]?.slice(0,2)||"X"} </span><div><b>{current.name}</b><small>{current.product}</small></div><span className="conversation-demo">DEMO</span></div><div className="message-list">{current.messages.map((msg,i)=><div className={`message-row ${msg.from==="me"?"mine":""}`} key={i}><div className="message-bubble">{msg.text}<small>{i===current.messages.length-1?current.time:"Bugun"}</small></div></div>)}</div><form className="message-composer" onSubmit={e=>{e.preventDefault();send();}}><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="Xabar yozing..."/><button className="primary-button" disabled={!message.trim()}><Send size={17}/>Yuborish</button></form></section>
    </div>
  </div>;
}

function UzumConnectGuideModal({ onClose, onContinue }) {
  return <Modal title="Uzum Market’ni ulash" onClose={onClose}>
    <div className="record-form">
      <div className="security-note">
        <ShoppingBag size={20}/>
        <div><b>1. Uzum Seller kabinetini oching</b><p>O‘zingizning sotuvchi kabinetingizga kiring va profil menyusidan API kalitlari bo‘limini oching.</p></div>
      </div>
      <a className="outline-button" href="https://seller.uzum.uz/" target="_blank" rel="noopener noreferrer">Uzum Seller kabinetini ochish <ExternalLink size={15}/></a>
      <div className="security-note">
        <CheckCircle2 size={20}/>
        <div><b>2. API kalitini yarating</b><p>Kalit nomini SavdoPilot deb belgilang, kerakli do‘konlarni tanlang va ruxsat turida <b>Faqat o‘qish</b>ni tanlang. Kalitni yarating va nusxalang — u odatda faqat bir marta ko‘rsatiladi.</p></div>
      </div>
      <div className="security-note">
        <Users size={20}/>
        <div><b>3. Menejer qo‘shish shart emas</b><p>SavdoPilot’ning hozirgi read-only API ulanishi uchun alohida menejer yoki xodim qo‘shish talab qilinmaydi. Menejer faqat standart API’da mavjud bo‘lmagan ayrim kengaytirilgan imkoniyatlar uchun kerak bo‘lishi mumkin.</p></div>
      </div>
      <small className="form-hint">Xavfsizlik: API kalitini hech kimga yubormang. SavdoPilot uni serverda shifrlangan holda saqlaydi va faqat o‘qish so‘rovlarida ishlatadi.</small>
      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onClose}>Keyinroq</button>
        <button type="button" className="primary-button" onClick={onContinue}>API kalitini kiritish <ArrowRight size={15}/></button>
      </div>
    </div>
  </Modal>;
}

function UzumConnectModal({ onClose, onConnected }) {
  const [apiToken, setApiToken] = useState("");
  const [shops, setShops] = useState([]);
  const [shopId, setShopId] = useState("");
  const [connectionName, setConnectionName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [discovered, setDiscovered] = useState(false);
  const [rateLimitUntil, setRateLimitUntil] = useState(0);
  const [rateLimitRemaining, setRateLimitRemaining] = useState(0);

  useEffect(() => {
    if (!rateLimitUntil) {
      setRateLimitRemaining(0);
      return undefined;
    }

    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((rateLimitUntil - Date.now()) / 1000));
      setRateLimitRemaining(remaining);
      if (remaining === 0) {
        setRateLimitUntil(0);
      }
    };

    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitUntil]);

  const discover = async (event) => {
    event.preventDefault();
    if (!apiToken.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await marketplaceApi.discoverUzum(apiToken.trim());
      const accessibleShops = (result?.shops || []).filter((shop) => shop?.id);
      if (!accessibleShops.length) {
        throw new Error("Ushbu API kalitiga tegishli do‘kon topilmadi.");
      }
      setShops(accessibleShops);
      setShopId(String(accessibleShops[0].id));
      setConnectionName(accessibleShops[0].name || "Uzum Market");
      setDiscovered(true);
    } catch (err) {
      if (err.status === 429) {
        const waitSeconds = err.retryAfterSeconds || 60;
        setRateLimitUntil(Date.now() + waitSeconds * 1000);
        setError("So‘rovlar limiti vaqtincha to‘ldi. Qayta urinishdan oldin kuting.");
      } else {
        setError(err.message || "Uzum do‘konlarini aniqlab bo‘lmadi.");
      }
    } finally {
      setBusy(false);
    }
  };

  const connect = async (event) => {
    event.preventDefault();
    if (!apiToken.trim() || !shopId || !connectionName.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await marketplaceApi.connectUzum({
        name: connectionName.trim(),
        shopId,
        apiToken: apiToken.trim()
      });
      setApiToken("");
      await onConnected();
      onClose();
    } catch (err) {
      if (err.status === 429) {
        const waitSeconds = err.retryAfterSeconds || 60;
        setRateLimitUntil(Date.now() + waitSeconds * 1000);
        setError("Ulash urinishlari limiti vaqtincha tugadi. Yana urinish uchun " + waitSeconds + " soniya kuting.");
      } else {
        setError(err.message || "Uzum ulash bajarilmadi.");
      }
    } finally {
      setBusy(false);
    }
  };

  return <Modal title="Uzum Market’ni ulash" onClose={onClose}>
    <form className="record-form" onSubmit={discovered ? connect : discover}>
      <label>Uzum Seller API kaliti
        <input type="password" value={apiToken} disabled={busy} onChange={(event) => { setApiToken(event.target.value); setDiscovered(false); setShops([]); setShopId(""); }} placeholder="API kalitini kiriting" autoComplete="off" required minLength={20}/>
      </label>
      <small className="form-hint">Faqat o‘zingizga tegishli API kalitidan foydalaning. SavdoPilot faqat o‘qish so‘rovlarini yuboradi; kalit brauzer xotirasida saqlanmaydi.</small>
      {!discovered
        ? <button className="primary-button" type="submit" disabled={busy || rateLimitRemaining > 0 || apiToken.trim().length < 20}>{busy ? "Do‘konlar tekshirilmoqda..." : rateLimitRemaining > 0 ? "Kuting: " + rateLimitRemaining + " s" : "Do‘konlarni topish"}</button>
        : <>
            <label>Uzum do‘koni
              <select value={shopId} onChange={(event) => {
                const selected = shops.find((shop) => String(shop.id) === event.target.value);
                setShopId(event.target.value);
                setConnectionName(selected?.name || "Uzum Market");
              }} required>
                {shops.map((shop) => <option key={shop.id} value={String(shop.id)}>{shop.name || ("Do‘kon #" + shop.id)}</option>)}
              </select>
            </label>
            <label>SavdoPilot ichidagi nomi
              <input value={connectionName} onChange={(event) => setConnectionName(event.target.value)} maxLength={120} required/>
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => { setDiscovered(false); setShops([]); setShopId(""); }}>Ortga</button>
              <button className="primary-button" type="submit" disabled={busy || rateLimitRemaining > 0 || !shopId || !connectionName.trim()}>{busy ? "Ulanmoqda..." : rateLimitRemaining > 0 ? "Kuting: " + rateLimitRemaining + " s" : "Ulashni yakunlash"}</button>
            </div>
          </>}
      {error && <div className="auth-feedback" role="alert">{error}</div>}
      <small className="form-hint">Ulash uchun HTTPS backend manzilidan foydalaning. Server API kalitini shifrlangan holda saqlaydi.</small>
    </form>
  </Modal>;
}

export function IntegrationsPage() {
  const {notify}=useContext(UIContext);
  const location=useLocation();
  const navigate=useNavigate();
  const [connections,setConnections]=useState([]);
  const [syncRuns,setSyncRuns]=useState([]);
  const [status,setStatus]=useState(marketplaceApi.isConfigured() ? "loading" : "not_configured");
  const [error,setError]=useState(null);
  const [connectOpen,setConnectOpen]=useState(false);
  const [guideOpen,setGuideOpen]=useState(false);
  const [busyAction,setBusyAction]=useState("");
  const [reloadKey,setReloadKey]=useState(0);

  const load = async (signal) => {
    if (!marketplaceApi.isConfigured()) {
      setStatus("not_configured");
      setConnections([]);
      setSyncRuns([]);
      return;
    }
    setStatus("loading");
    setError(null);
    try {
      const [connectionResult,runResult] = await Promise.all([
        marketplaceApi.connections(signal),
        marketplaceApi.syncRuns(signal)
      ]);
      setConnections(marketplaceApi.collection(connectionResult));
      setSyncRuns(marketplaceApi.collection(runResult));
      setStatus("connected");
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err);
      setStatus("error");
    }
  };

  useEffect(() => {
    const openGuide = () => startConnect();
    window.addEventListener("sellway:open-uzum-connect", openGuide);
    return () => window.removeEventListener("sellway:open-uzum-connect", openGuide);
  }, [marketplaceApi.isConfigured()]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [reloadKey]);

  const refresh = async () => {
    await load();
  };

  const startConnect = () => {
    if (!marketplaceApi.isConfigured()) {
      notify(marketplaceApi.readiness()?.title || "Uzum ulanishi tayyor emas.");
      return;
    }
    setGuideOpen(true);
  };

  useEffect(() => {
    if (!location.state?.openUzumGuide) return;
    startConnect();
    navigate(location.pathname, { replace: true, state: null });
  }, [location.key]);

  const runAction = async (action, connectionId) => {
    setBusyAction(action + ":" + connectionId);
    setError(null);
    try {
      if (action === "test") await marketplaceApi.testConnection(connectionId);
      if (action === "sync") await marketplaceApi.syncConnection(connectionId);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyAction("");
    }
  };

  const readiness = marketplaceApi.readiness();
  const statusText = (value) => ({
    connected: "Ulangan",
    pending: "Tekshirish kerak",
    error: "Xatolik"
  }[value] || "Noma’lum");
  const statusTone = (value) => value === "connected" ? "green" : value === "error" ? "red" : "amber";
  const otherItems=[
    ["MoySklad","Ombor / ERP","Tovar qoldig‘i va ombor sinxronizatsiyasi.","M","violet"]
  ];

  return <div className="page-stack">
    <PageTitle title="Integratsiyalar" description="SavdoPilot’ni tashqi xizmatlar va marketplace tizimlariga ulang."/>
    <div className="page-title-row">
      <div className="page-title-copy"><div className="eyebrow">UZUM SELLER API</div><p>Do‘konni ulang, ulanishni tekshiring va o‘qish rejimidagi sinxronizatsiyani boshlang.</p></div>
      <div className="toolbar-actions">
        <button className="outline-button" onClick={() => { setReloadKey((value) => value + 1); }} disabled={status === "loading"}><RefreshCw size={15}/>Yangilash</button>
      </div>
    </div>

    {status === "not_configured" && readiness && <section className="panel security-note"><ShieldAlert size={20}/><div><b>{readiness.title}</b><p>{readiness.message}</p>{readiness.signIn && <Link to="/login">Tizimga kirish</Link>}</div></section>}
    {status === "error" && <section className="analytics-error panel"><AlertTriangle size={19}/><div><b>{error?.status === 401 ? "Sessiya muddati tugagan" : error?.status === 402 ? "Joriy tarifda do‘kon ulash imkoni yo‘q" : "Integratsiyalarni yuklashda xatolik"}</b><span>{error?.message || "Server bilan aloqa uzildi."}</span></div><button className="outline-button" onClick={refresh}><RefreshCw size={14}/>Qayta urinish</button></section>}

    {connections.length === 0 ? <div className="integration-grid">
      <div className="integration-card">
        <div className="integration-top"><span className="integration-logo blue">U</span><span className="connection-state"><i/> {status === "loading" ? "Yuklanmoqda" : status === "not_configured" ? "Ma’lumot yo‘q" : status === "error" ? "Holati noma’lum" : "Ulanmagan"}</span></div>
        <small>Marketplace</small><h3>Uzum Market</h3><p>Mahsulot, buyurtma, qoldiq va moliya ma’lumotlarini xavfsiz o‘qish rejimida sinxronlang.</p>
      </div>
    </div> : <div className="integration-grid">{connections.map((connection) => <div className="integration-card" key={connection.id}>
      <div className="integration-top"><span className="integration-logo blue">U</span><span className={"connection-state " + statusTone(connection.status)}><i/> {statusText(connection.status)}</span></div>
      <small>Uzum Market · {connection.shop_id}</small><h3>{connection.name}</h3>
      <p>{connection.last_successful_sync_at ? "Oxirgi muvaffaqiyatli sinxronizatsiya: " + new Date(connection.last_successful_sync_at).toLocaleString("uz-UZ") : "Hali muvaffaqiyatli sinxronizatsiya yo‘q."}</p>
      <div className="toolbar-actions">
        <button className="outline-button" onClick={() => runAction("test",connection.id)} disabled={!!busyAction}>{busyAction === "test:" + connection.id ? "Tekshirilmoqda..." : "Tekshirish"}</button>
        <button className="primary-button" onClick={() => runAction("sync",connection.id)} disabled={!!busyAction || connection.status !== "connected"}>{busyAction === "sync:" + connection.id ? "Navbatga qo‘yilmoqda..." : "Sinxronlash"}</button>
      </div>
    </div>)}</div>}

    <div className="integration-grid"><TelegramIntegrationCard/></div>
    {otherItems.length > 0 && <div className="integration-grid">{otherItems.map(([name,type,desc,letter,tone])=><div className="integration-card" key={name}><div className="integration-top"><span className={"integration-logo " + tone}>{letter}</span><span className="connection-state"><i/> Hozircha ulanmagan</span></div><small>{type}</small><h3>{name}</h3><p>{desc}</p><button className="outline-button" onClick={()=>notify(name+" integratsiyasi keyingi bosqichda ulanadi")}>Sozlash <ArrowRight size={15}/></button></div>)}</div>}

    {syncRuns.length > 0 && <section className="panel data-panel">
      <div className="panel-heading"><div><h2>Oxirgi sinxronizatsiyalar</h2><p>Uzum’dan o‘qilgan ma’lumotlar holati</p></div><button className="outline-button" onClick={refresh}><RefreshCw size={14}/>Yangilash</button></div>
      <div className="table-wrap"><table><thead><tr><th>Resurs</th><th>Holat</th><th>Sahifa</th><th>Yozuv</th><th>Xabar</th></tr></thead><tbody>{syncRuns.slice(0,12).map((run) => <tr key={run.id}><td>{run.resource}</td><td>{run.status}</td><td>{run.pages_processed}</td><td>{run.records_processed}</td><td>{run.safe_error || run.error_code || "—"}</td></tr>)}</tbody></table></div>
      </section>}

    {status === "connected" && connections.length === 0 && <div className="panel security-note"><ShieldAlert size={20}/><div><b>Uzum do‘koni hali ulanmagan</b><p>Avval API kalitini tekshiring va unga tegishli do‘konni tanlang. Kalit browser storage’da saqlanmaydi.</p></div></div>}
    {guideOpen && <UzumConnectGuideModal onClose={() => setGuideOpen(false)} onContinue={() => { setGuideOpen(false); setConnectOpen(true); }}/>}
    {connectOpen && <UzumConnectModal onClose={() => setConnectOpen(false)} onConnected={refresh}/>}
  </div>;
}

export function SettingsPage() {
  const {notify}=useContext(UIContext);
  const [active,setActive]=useState("Profil");
  const [store,setStore]=useState("Demo do‘kon");
  const [notifications,setNotifications]=useState(true);
  const sections=["Profil","Marketplace ulanishi","Do‘konlar","Yo‘qolgan mahsulotlar","Bildirishnomalar","Tarif va obuna"];
  return <div className="page-stack"><PageTitle title="Sozlamalar" description="Profil, do‘konlar, xavfsizlik va bildirishnoma parametrlarini boshqaring."/><DemoNotice/><div className="settings-layout panel"><aside className="settings-nav">{sections.map(s=><button className={active===s?"active":""} key={s} onClick={()=>setActive(s)}>{s}</button>)}</aside><section className="settings-content"><h2>{active}</h2><p className="settings-description">Bu sozlamalar lokal demo interfeysida ko‘rsatiladi.</p>{active==="Profil"? <><label className="settings-label">Profil nomi<input defaultValue="SavdoPilot demo"/></label><label className="settings-label">Elektron pochta<input defaultValue="demo@example.local" disabled/></label><button className="primary-button" onClick={()=>notify("Profil o‘zgarishlari lokal demo sifatida saqlandi")}>Saqlash</button></>:active==="Do‘konlar"?<><label className="settings-label">Do‘kon nomi<input value={store} onChange={e=>setStore(e.target.value)}/></label><div className="connected-store"><span className="integration-logo blue">U</span><div><b>{store}</b><small>Uzum Market · Demo</small></div><Status value="Demo"/></div><button className="primary-button" onClick={()=>notify("Do‘kon nomi lokal demoda saqlandi")}>Saqlash</button></>:active==="Bildirishnomalar"?<label className="toggle-row"><span><b>Bildirishnomalar</b><small>Qoldiq va buyurtma ogohlantirishlari</small></span><input type="checkbox" checked={notifications} onChange={e=>setNotifications(e.target.checked)}/></label>:<div className="settings-placeholder"><ShieldAlert size={22}/><b>{active} sozlamalari</b><span>Real servis integratsiyasi keyingi bosqichda qo‘shiladi.</span></div>}</section></div></div>;
}

export function SupportPage() {
  const {notify}=useContext(UIContext);
  const [tab,setTab]=useState("Murojaat yuborish");
  const [subject,setSubject]=useState("");
  const [body,setBody]=useState("");
  return <div className="page-stack"><PageTitle title="Yordam markazi" description="Savol, muammo yoki takliflaringizni yozib qoldiring."/><DemoNotice/><div className="panel support-panel"><div className="tab-bar">{["Murojaat yuborish","Mening murojaatlarim"].map(t=><button className={tab===t?"active":""} onClick={()=>setTab(t)} key={t}>{t}</button>)}</div>{tab==="Murojaat yuborish"?<form className="support-form" onSubmit={e=>{e.preventDefault();notify("Murojaat demo rejimida qayd etildi");setSubject("");setBody("");}}><label>Mavzu<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Murojaat mavzusi" required/></label><label>Xabar<textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="Savolingizni batafsil yozing..." rows="5" required/></label><button className="primary-button"><Send size={16}/>Yuborish</button></form>:<div className="empty-state"><FileText size={24}/><b>Hozircha murojaatlar yo‘q</b><span>Yuborgan murojaatlaringiz shu yerda ko‘rinadi.</span></div>}</div></div>;
}

export function NotFoundPage() {
  return <div className="empty-state not-found"><HelpCircle size={30}/><h2>Sahifa topilmadi</h2><p>Bu bo‘lim hali yaratilmagan yoki manzil o‘zgargan.</p><Link className="primary-button" to="/dashboard">Bosh sahifaga qaytish</Link></div>;
}
