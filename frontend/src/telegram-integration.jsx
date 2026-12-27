import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ExternalLink, RefreshCw, Send, ShieldAlert, Unlink } from "lucide-react";
import { Link } from "react-router-dom";
import { authApi } from "./auth-api";

export function TelegramIntegrationCard() {
  const [status, setStatus] = useState(authApi.isAuthenticated() ? "loading" : "signed_out");
  const [account, setAccount] = useState(null);
  const [deepLink, setDeepLink] = useState(sessionStorage.getItem("sellway_telegram_deep_link") || "");
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    if (!authApi.isAuthenticated()) {
      setStatus("signed_out");
      setAccount(null);
      return;
    }
    setStatus("loading");
    setError("");
    try {
      const result = await authApi.telegramStatus();
      setAccount(result.account || null);
      setStatus(result.verified ? "verified" : "unlinked");
      if (result.verified) {
        setDeepLink("");
        sessionStorage.removeItem("sellway_telegram_deep_link");
      }
    } catch (err) {
      setError(err.message || "Telegram holatini tekshirib bo‘lmadi.");
      setStatus("error");
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const createLink = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authApi.newTelegramLink();
      if (!result?.configured || !result?.deep_link) {
        setDeepLink("");
        setStatus("unconfigured");
        setError("Telegram bot hali serverda sozlanmagan. Bot tokeni, username va webhook secret serverda sozlanishi kerak.");
      } else {
        setDeepLink(result.deep_link);
        setExpiresAt(result.expires_at || "");
        setStatus("unlinked");
        setNotice("Bir martalik bog‘lash havolasi yaratildi. Havola qisqa muddat amal qiladi.");
      }
    } catch (err) {
      setError(err.message || "Telegram havolasini yaratib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    if (!window.confirm("Telegram hisobini SavdoPilot’dan uzishni tasdiqlaysizmi?")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await authApi.unlinkTelegram();
      setAccount(null);
      setDeepLink("");
      setExpiresAt("");
      setStatus("unlinked");
      setNotice("Telegram hisobi uzildi.");
    } catch (err) {
      setError(err.message || "Telegram hisobini uzib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const subtitle = status === "verified" ? "Hisob bog‘langan"
    : status === "loading" ? "Holat tekshirilmoqda"
    : status === "signed_out" ? "Kirish talab qilinadi"
    : status === "unconfigured" ? "Server sozlamasi kerak"
    : status === "error" ? "Tekshiruvda xatolik"
    : "Hali ulanmagan";

  return <section className="integration-card telegram-integration-card">
    <div className="integration-top">
      <span className="integration-logo sky"><Send size={19}/></span>
      <span className={"connection-state " + (status === "verified" ? "green" : status === "error" ? "red" : "")}>
        <i/>{subtitle}
      </span>
    </div>
    <small>Hisob tasdiqlash va bildirishnoma kanali</small>
    <h3>Telegram</h3>
    {status === "verified" && account ? <>
      <p>SavdoPilot hisobi Telegram bilan bog‘langan. {account.username ? "@" + account.username : account.first_name || "Telegram foydalanuvchisi"}.</p>
      {account.linked_at && <small className="telegram-linked-date">Bog‘langan: {new Date(account.linked_at).toLocaleString("uz-UZ")}</small>}
      <button className="outline-button" onClick={unlink} disabled={busy}><Unlink size={15}/>{busy ? "Uzilmoqda..." : "Telegramni uzish"}</button>
    </> : status === "signed_out" ? <>
      <p>Telegram hisobini boshqarish uchun avval SavdoPilot hisobingizga kiring.</p>
      <Link className="outline-button" to="/login">Tizimga kirish</Link>
    </> : <>
      <p>Hisobingizni bir martalik havola orqali ulang. Bot bilan bog‘lanish amalga oshmaguncha status tasdiqlanmaydi.</p>
      {deepLink && <div className="telegram-link-box">
        <a className="primary-button" href={deepLink} target="_blank" rel="noreferrer"><Send size={15}/>Telegram botni ochish <ExternalLink size={14}/></a>
        {expiresAt && <small>Havola amal qilish muddati: {new Date(expiresAt).toLocaleString("uz-UZ")}</small>}
      </div>}
      <div className="toolbar-actions">
        <button className="outline-button" onClick={refresh} disabled={busy || status === "loading"}><RefreshCw size={14}/>Holatni tekshirish</button>
        <button className="primary-button" onClick={createLink} disabled={busy}>{busy ? "Tayyorlanmoqda..." : "Ulash havolasini olish"} <ExternalLink size={14}/></button>
      </div>
    </>}
    {status === "unconfigured" && <div className="telegram-card-note"><ShieldAlert size={16}/>Bot konfiguratsiyasi server egasi tomonidan kiritilishi kerak.</div>}
    {error && <div className="telegram-card-feedback error"><AlertCircle size={15}/>{error}</div>}
    {notice && <div className="telegram-card-feedback success"><CheckCircle2 size={15}/>{notice}</div>}
  </section>;
}
