import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, BarChart3, Boxes, ChevronDown, CirclePlay, LockKeyhole, Store, TrendingUp, Zap } from "lucide-react";
import { BrandLink } from "./brand";
import { demoOverview, periods } from "./sales-period";
import { number } from "./seller-rules";
import { authApi } from "./auth-api";
import "./landing.css";

const features = [
  [Boxes, "Ombor nazorati", "FBO va FBS qoldig‘ini alohida ko‘ring. Zaxira qachon tugashini va yana qancha tovar kerakligini hisoblang.", "products"],
  [BarChart3, "Savdo va foyda", "Tushum, komissiya, logistika va qaytarishlarni solishtiring. Foydasi past mahsulotlarni toping.", "finance/profit"],
  [Zap, "Savdo yordamchisi", "Qaysi mahsulotni buyurtma qilish kerak? Qancha pul yechishga tayyor? Javobni do‘kon hisobotingizdan oling.", "ai"]
];

function SalesPreview({ period, selectPeriod }) {
  const { summary, trend, previousSummary } = useMemo(() => demoOverview(period), [period]);
  const [selected, setSelected] = useState(null);
  const max = Math.max(...trend.map(day => day.revenue_uzs));
  const min = Math.min(...trend.map(day => day.revenue_uzs));
  const selectedIndex = selected ?? trend.findIndex(day => day.revenue_uzs === max);
  const current = trend[selectedIndex];
  const x = index => index * 480 / (trend.length - 1);
  const y = value => 148 - (value - min) / Math.max(1, max - min) * 108;
  const line = trend.map((day, index) => (index ? "L" : "M") + x(index) + " " + y(day.revenue_uzs)).join(" ");
  const delta = (summary.revenue_uzs / previousSummary.revenue_uzs - 1) * 100;
  const dayLabel = date => date.slice(8) + "." + date.slice(5,7);
  return <section className="sales-preview" aria-label="Demo do‘kon savdosi">
    <div className="preview-head"><span><Store size={17}/> Demo do‘kon</span>
      <div className="demo-periods">{periods.map(value => <button key={value} aria-pressed={period === value}
        onClick={() => {setSelected(null); selectPeriod(value);}}>{value}</button>)}</div>
    </div>
    <div className="demo-total"><span>Jami tushum</span>
      <div><b>{number(summary.revenue_uzs / 1e6)} <small>mln so‘m</small></b>
        <em title="Oldingi davrga nisbatan"><TrendingUp size={15}/>{delta > 0 ? "+" : ""}{number(delta)}%</em></div>
    </div>
    <div className="preview-plot" onPointerLeave={() => setSelected(null)}
      onPointerMove={event => {
        const rect = event.currentTarget.getBoundingClientRect();
        setSelected(Math.round(Math.max(0,Math.min(1,(event.clientX - rect.left) / rect.width)) * (trend.length - 1)));
      }}>
      <svg viewBox="0 0 480 180" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="plot-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#63e3bd" stopOpacity=".38"/><stop offset="100%" stopColor="#63e3bd" stopOpacity=".01"/>
        </linearGradient></defs>
        {[45,90,135,179].map(v => <path key={v} d={"M0 " + v + "H480"} stroke="#ffffff20" strokeDasharray="4 5"/>)}
        <path d={line + " L480 180 H0 Z"} fill="url(#plot-fill)"/>
        <path d={line} fill="none" stroke="#6ce7c0" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
        <path d={"M" + x(selectedIndex) + " " + y(current.revenue_uzs) + "V180"} stroke="#f8ca63" strokeDasharray="4 4"/>
      </svg>
      <i style={{left:x(selectedIndex)/4.8+"%",top:y(current.revenue_uzs)/1.8+"%"}}/>
      <output style={{left:"clamp(62px," + x(selectedIndex)/4.8 + "%,100% - 62px)", top:y(current.revenue_uzs)/1.8+"%"}}>
        {dayLabel(current.date)} · {number(current.revenue_uzs / 1e6)} mln
      </output>
    </div>
    <div className="preview-dates">{[0, .25, .5, .75, 1].map(f => <span key={f}>{dayLabel(trend[Math.round(f * (trend.length-1))].date)}</span>)}</div>
    <div className="demo-footer">
      <div><span>Sotuvchi foydasi</span><b>{number(summary.seller_profit_uzs / 1e6)} mln</b></div>
      <div><span>Buyurtmalar</span><b>{number(summary.orders)}</b></div>
      <div><span>Marja</span><b>{number(summary.seller_profit_margin_percent)}%</b></div>
    </div>
  </section>;
}

export function LandingPage() {
  const signedIn = authApi.isAuthenticated();
  const [period, selectPeriod] = useState("30 kun");
  const openPanel = () => { if (!signedIn) sessionStorage.setItem("savdopilot-period", period); };
  return <div className="welcome">
    <header className="landing-nav">
      <BrandLink appearance="animated"/>
      <nav><a href="#features">Imkoniyatlar</a><a href="#workflow">Qanday ishlaydi</a><a href="#questions">Savollar</a></nav>
      <div className="landing-nav-actions">{!signedIn && <Link to="/login">Kirish</Link>}
        <Link className="primary-button" to={signedIn ? "/dashboard" : "/register"}>{signedIn ? "Panelim" : "Ro‘yxatdan o‘tish"} <ArrowUpRight size={17}/></Link>
      </div>
    </header>
    <main>
      <div className="welcome-band">
        <svg className="contours" viewBox="0 0 920 660" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({length:26},(_,i)=><path key={i} d={"M-80 "+(490+i*10)+" C320 "+(710+i*9)+" 355 "+(90+i*7)+" 590 "+(80+i*9)+" S920 "+(260+i*13)+" 1040 "+(60+i*10)} fill="none" stroke="currentColor"/>)}
        </svg>
        <section className="welcome-hero">
          <div className="welcome-copy">
            <div className="welcome-caption"><i/> UZUM MARKET SOTUVCHILARI UCHUN</div>
            <h1>Savdoni boshqaring.<br/><span>Foydani ko‘ring.</span></h1>
            <p>Qaysi tovar tugayapti, qancha pul yechishga tayyor va qaysi mahsulot foyda keltiryapti? SavdoPilot buni bitta panelda ko‘rsatadi.</p>
            <div className="welcome-actions">
              <Link onClick={openPanel} className="primary-button" to="/dashboard">{signedIn ? "Panelimga kirish" : "Demoni sinash"}<ArrowRight size={19}/></Link>
              <a href="#workflow"><CirclePlay size={20}/> Qanday ishlaydi</a>
            </div>
            <small><LockKeyhole size={14}/> {signedIn ? "Uzum bilan faqat o‘qish rejimida ishlaydi" : "Demo uchun API kaliti va ro‘yxatdan o‘tish talab qilinmaydi"}</small>
          </div>
          <SalesPreview period={period} selectPeriod={selectPeriod}/>
        </section>
      </div>
      <section className="welcome-section" id="features">
        <div className="welcome-caption">IMKONIYATLAR</div><h2>Do‘koningizda bugun nima muhim?</h2>
        <div className="welcome-features">{features.map(([Icon,title,detail,path]) =>
          <Link key={path} to={"/dashboard/" + path} onClick={openPanel}>
            <span><Icon size={23}/></span><h3>{title}<ArrowUpRight size={18}/></h3><p>{detail}</p>
          </Link>)}</div>
      </section>
      <section className="welcome-section welcome-steps" id="workflow">
        <div><div className="welcome-caption">BOSHLASH</div><h2>Uzum do‘konini ulash</h2>
          <Link className="primary-button" to={signedIn ? "/dashboard/integrations" : "/register"}>Boshlash <ArrowRight size={16}/></Link></div>
        <ol>{["Hisob yarating yoki mavjud hisobingizga kiring.", "Uzum Seller’da faqat o‘qish uchun API kalitini yarating.", "Integratsiyalarda do‘konni tanlang va sinxronlashni boshlang."].map((step,i) => <li key={step}><b>0{i+1}</b>{step}</li>)}</ol>
      </section>
      <section className="welcome-section welcome-faq" id="questions">
        <h2>Ko‘p so‘raladigan savollar</h2>
        {[
          ["Yordamchi qanday ishlaydi?", "Yordamchi savdo hisobotini tayyor qoidalar bo‘yicha tahlil qiladi. Savolingiz brauzerda qoladi. Tashqi AI kaliti kerak emas."],
          ["SavdoPilot buyurtmalarimni o‘zgartiradimi?", "Uzum ulanishi faqat ma’lumot o‘qiydi. Qayta xarid va to‘lov bo‘yicha qarorlarni o‘zingiz qabul qilasiz."],
          ["Demo va do‘kon ma’lumotlari qanday farqlanadi?", "Demo namunaviy raqamlarni ko‘rsatadi. O‘z savdongizni ko‘rish uchun do‘konni ulang va tahlilni qo‘llaydigan tarifni tanlang."]
        ].map(([question, text]) => <details key={question}><summary>{question}<ChevronDown size={17}/></summary><p>{text}</p></details>)}
      </section>
    </main>
    <footer className="welcome-footer"><BrandLink/><span>© SavdoPilot 2026</span></footer>
  </div>;
}
