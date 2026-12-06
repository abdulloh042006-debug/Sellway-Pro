import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, ArrowRight, CheckCircle2, ExternalLink, Mail, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { authApi } from "./auth-api";

export function VerifyPhonePage() {
  const navigate = useNavigate();
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [emailVerified,setEmailVerified] = useState(sessionStorage.getItem("sellway_email_verified") === "true");
  const [telegramVerified,setTelegramVerified] = useState(sessionStorage.getItem("sellway_telegram_verified") === "true");
  const [deepLink,setDeepLink] = useState(sessionStorage.getItem("sellway_telegram_deep_link") || "");
  const hasSession = Boolean(sessionStorage.getItem("sellway_access_token"));
  const demoSession = Boolean(sessionStorage.getItem("sellway-demo-session"));

  const resendEmail = async () => {
    setBusy(true); setMessage("");
    try {
      await authApi.resendEmailVerification();
      setMessage("Tasdiqlash xati yuborildi. Email pochtangizni tekshiring.");
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  };

  const refreshStatus = async () => {
    setBusy(true); setMessage("");
    try {
      const result = await authApi.refresh();
      const emailOk = Boolean(result.user?.email_verified_at);
      const telegramOk = Boolean(result.telegram_verified);
      setEmailVerified(emailOk);
      setTelegramVerified(telegramOk);
      if (emailOk && telegramOk) navigate("/dashboard");
      else setMessage("Tasdiqlash holati yangilandi. Tugallanmagan bosqichni yakunlang.");
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  };

  const refreshTelegramLink = async () => {
    setBusy(true); setMessage("");
    try {
      const telegram = await authApi.newTelegramLink();
      setDeepLink(telegram?.deep_link || "");
      if (!telegram?.deep_link) setMessage("Telegram bot sozlamasi backend’da hali yoqilmagan.");
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  };

  return <div className="verify-page">
    <header className="verify-header">
      <Link to="/" className="brand-lockup"><span className="brand-mark"><Activity size={20}/></span>SELLWAY<span className="brand-mini">PRO</span></Link>
      <div className="language-switch"><button className="active">UZ</button><button>RU</button></div>
    </header>
    <main className="verify-main">
      <section className="verify-card">
        <div className="verify-icon"><ShieldCheck size={28}/></div>
        <h1>Telefon raqamingizni tasdiqlang</h1>
        <p>Sellway analytics va do‘kon ma’lumotlariga kirish uchun email hamda Telegram tasdiqlashi talab qilinadi.</p>

        {hasSession ? <>
          <div className="verify-status-row"><span><Mail size={17}/>Email tasdiqlash</span><b className={emailVerified ? "verified" : "pending"}>{emailVerified ? "Tasdiqlangan" : "Kutilmoqda"}</b></div>
          {!emailVerified && <button className="secondary-button verify-secondary" type="button" onClick={resendEmail} disabled={busy}><Mail size={16}/>Tasdiqlash xatini yuborish</button>}
          <div className="verify-status-row"><span><Send size={17}/>Telegram ulanishi</span><b className={telegramVerified ? "verified" : "pending"}>{telegramVerified ? "Ulangan" : "Kutilmoqda"}</b></div>
          {!telegramVerified && (deepLink ? <a className="primary-button verify-primary" href={deepLink} target="_blank" rel="noreferrer"><Send size={17}/>Telegram botni ochish <ExternalLink size={15}/></a> : <button className="secondary-button verify-secondary" type="button" onClick={refreshTelegramLink} disabled={busy}><Send size={16}/>Telegram ulanish havolasini olish</button>)}
          <button className="primary-button verify-primary" type="button" onClick={refreshStatus} disabled={busy}><RefreshCw size={16}/>{busy ? "Tekshirilmoqda..." : "Tasdiqlash holatini tekshirish"}</button>
        </> : <>
          <div className="empty-state"><CheckCircle2 size={24}/><b>Demo rejim</b><span>Haqiqiy hisobga kirmasdan interfeysni ko‘rishingiz mumkin.</span></div>
          <button className="primary-button verify-primary" type="button" onClick={()=>navigate("/dashboard")}>Demo panelga o‘tish <ArrowRight size={15}/></button>
        </>}

        {demoSession && !hasSession && <small>Demo hisob alohida saqlanadi; haqiqiy API sessiyasi ochilmagan.</small>}
        {message && <div className="auth-feedback" role="status">{message}</div>}
        <small>Telegram botdagi Start tugmasini bosing, emaildagi tasdiqlash havolasini oching, so‘ng holatni tekshiring.</small>
      </section>
    </main>
  </div>;
}
