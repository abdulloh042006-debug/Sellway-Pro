import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, ArrowRight, CheckCircle2, ExternalLink, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { authApi } from "./auth-api";

export function VerifyPhonePage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState(false);
  const [verified, setVerified] = useState(false);
  const [deepLink, setDeepLink] = useState(sessionStorage.getItem("sellway_telegram_deep_link") || "");
  const [challengeId, setChallengeId] = useState(sessionStorage.getItem("sellway_telegram_challenge") || "");
  const [code, setCode] = useState("");
  const hasSession = Boolean(sessionStorage.getItem("sellway_access_token"));
  const demoSession = Boolean(sessionStorage.getItem("sellway-demo-session"));

  const refreshStatus = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await authApi.refresh();
      setVerified(Boolean(result.telegram_verified));
      const telegram = await authApi.telegramStatus();
      setLinked(Boolean(telegram.linked));
      if (result.telegram_verified) navigate("/dashboard");
      else if (telegram.linked) setMessage("Telegram ulangan. Kirish kodini yuboring.");
      else setMessage("Telegram botni hisobingizga ulang.");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (hasSession) refreshStatus();
    // The login response already stores the challenge and Telegram deep link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createTelegramLink = async () => {
    setBusy(true);
    setMessage("");
    try {
      const telegram = await authApi.newTelegramLink();
      setDeepLink(telegram?.deep_link || "");
      if (!telegram?.deep_link) setMessage("Telegram bot tokeni va username’i backend’da sozlanmagan.");
      else setMessage("Havolani oching va Telegram botda Start tugmasini bosing.");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await authApi.sendTelegramCode();
      setChallengeId(result.challenge.challenge_id);
      setMessage("6 xonali kod Telegram botga yuborildi. Kod 5 daqiqa amal qiladi.");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await authApi.verifyTelegramCode(challengeId, code);
      setVerified(true);
      navigate("/dashboard");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return <div className="verify-page">
    <header className="verify-header">
      <Link to="/" className="brand-lockup"><span className="brand-mark"><Activity size={20}/></span>SELLWAY<span className="brand-mini">PRO</span></Link>
      <div className="language-switch"><button className="active">UZ</button><button>RU</button></div>
    </header>
    <main className="verify-main">
      <section className="verify-card">
        <div className="verify-icon"><ShieldCheck size={28}/></div>
        <h1>Telegram orqali tasdiqlash</h1>
        <p>Google hisobingiz tasdiqlandi. Sellway Pro’ga kirishni yakunlash uchun Telegram botga yuborilgan 6 xonali kodni kiriting.</p>

        {hasSession ? <>
          <div className="verify-status-row">
            <span><Send size={17}/>Telegram ulanishi</span>
            <b className={linked ? "verified" : "pending"}>{linked ? "Ulangan" : "Ulanmagan"}</b>
          </div>
          {!linked && (deepLink
            ? <a className="primary-button verify-primary" href={deepLink} target="_blank" rel="noreferrer"><Send size={17}/>Telegram botni ochish <ExternalLink size={15}/></a>
            : <button className="secondary-button verify-secondary" type="button" onClick={createTelegramLink} disabled={busy}><Send size={16}/>Telegram’ni ulash havolasini olish</button>)}
          {linked && !challengeId && <button className="secondary-button verify-secondary" type="button" onClick={sendCode} disabled={busy}><Send size={16}/>Telegram kodini yuborish</button>}
          {linked && challengeId && <form onSubmit={verifyCode} className="telegram-code-form">
            <label htmlFor="telegram-code">Telegram botdagi 6 xonali kod</label>
            <input id="telegram-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" required/>
            <button className="primary-button verify-primary" type="submit" disabled={busy || code.length !== 6}>{busy ? "Tekshirilmoqda..." : "Kodni tasdiqlash"} <ArrowRight size={16}/></button>
            <button className="secondary-button verify-secondary" type="button" onClick={sendCode} disabled={busy}>Yangi kod yuborish</button>
          </form>}
          <button className="secondary-button verify-secondary" type="button" onClick={refreshStatus} disabled={busy}><RefreshCw size={16}/>{busy ? "Tekshirilmoqda..." : "Telegram holatini yangilash"}</button>
        </> : <>
          <div className="empty-state"><CheckCircle2 size={24}/><b>{demoSession ? "Demo rejim" : "Google sessiyasi topilmadi"}</b><span>{demoSession ? "Demo panelni ochishingiz mumkin." : "Qayta Google orqali kiring."}</span></div>
          <button className="primary-button verify-primary" type="button" onClick={() => navigate(demoSession ? "/dashboard" : "/login")}>{demoSession ? "Demo panelga o‘tish" : "Google orqali kirish"} <ArrowRight size={15}/></button>
        </>}

        {verified && <div className="auth-feedback">Telegram tasdiqlangan.</div>}
        {message && <div className="auth-feedback" role="status">{message}</div>}
        <small>Kod hech kimga berilmaydi. Sellway Pro xodimlari ham sizdan Telegram kodini so‘ramaydi.</small>
      </section>
    </main>
  </div>;
}
