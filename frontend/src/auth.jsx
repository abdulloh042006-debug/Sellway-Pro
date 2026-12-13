import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, CheckCircle2, ShieldCheck } from "lucide-react";
import { authApi } from "./auth-api";

function Brand() {
  return <Link to="/" className="brand-lockup"><span className="brand-mark"><Activity size={20}/></span>SELLWAY<span className="brand-mini">PRO</span></Link>;
}

function AuthAside({ register = false }) {
  return <aside className="login-aside">
    <Brand/>
    <div>
      <span className="eyebrow">SELLWAY — MARKETPLACE BOSHQARUVI</span>
      <h1>{register ? <>Savdoni emas,<br/>biznesni boshqaring.</> : <>Raqamlaringiz<br/>bir joyda.</>}</h1>
      <p>Google, bog‘langan Telegram hisobingiz yoki email va parol orqali kiring.</p>
      <div className="auth-benefits">
        {["SKU bo‘yicha foyda va tannarx", "Buyurtmalar FBO / FBS / DBS", "Ombor, moliya va hisobotlar", "Jamoa va vazifalarni boshqarish"].map((item) =>
          <span key={item}><CheckCircle2 size={16}/>{item}</span>
        )}
      </div>
    </div>
    <span className="login-footnote">Sellway Pro · Uzum seller boshqaruvi</span>
  </aside>;
}

export function Providers({ linking = false, googleLinked = false, telegramLinked = false }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

  const telegramId = import.meta.env.VITE_TELEGRAM_CLIENT_ID;
  const [nonceTG, setNonceTG] = useState("");
  const [attempt, retry] = useState(0);
  const [tgError, setTgError] = useState("");
  useEffect(() => {
    if (!telegramId || telegramLinked) return;
    let active = true;
    let timer;
    const prepare = async () => {
      try {
        if (!window.Telegram?.Login) {
          await new Promise((resolve, reject) => {
            let script = document.getElementById("telegram-login");
            if (!script) {
              script = document.createElement("script");
              script.id = "telegram-login";
              script.src = "https://oauth.telegram.org/js/telegram-login.js?6";
              document.head.appendChild(script);
            }
            script.addEventListener("load", resolve, { once: true });
            script.addEventListener("error", reject, { once: true });
          });
        }
        if (!active) return;
        const result = await authApi.telegramNonce();
        if (active) {
          setNonceTG(result.nonce);
          timer = setTimeout(prepare, 240000);
        }
      } catch { if (active) setTgError("Telegram Login xizmatiga ulanib bo‘lmadi."); }
    };
    prepare();
    return () => { active = false; clearTimeout(timer); };
  }, [telegramId, telegramLinked, attempt]);

  function telegramLogin() {
    setTgError("");
    window.Telegram.Login.auth({ client_id: Number(telegramId), nonce: nonceTG }, async data => {
      if (!data?.id_token) { setTgError("Telegram tasdiqlanmadi."); return; }
      setBusy(true);
      try {
        const result = await authApi.submit(linking ? "telegram/identity" : "telegram/login",
          { credential: data.id_token, nonce: nonceTG }, linking);
        if (linking) window.location.reload();
        else navigate(result.telegram_verified ? "/dashboard" : "/verify-phone");
      } catch (err) {
        setTgError(err.message);
        setNonceTG("");
        retry(value => value + 1);
      } finally { setBusy(false); }
    });
  }

  useEffect(() => {
    if (googleLinked) return;
    if (!clientId) {
      setError("Google orqali kirish sozlanmagan.");
      return undefined;
    }

    let active = true;
    let nonce = "";
    const initialize = () => {
      if (!active || !nonce || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        nonce,
        callback: async (response) => {
          if (!active || !response?.credential) return;
          setBusy(true);
          setError("");
          try {
            if (linking) {
              await authApi.submit("google/link", { credential: response.credential, nonce }, true);
              window.location.reload();
              return;
            }
            const result = await authApi.googleLogin(response.credential, nonce);
            if (result.telegram_verified) navigate("/dashboard");
            else navigate("/verify-phone");
          } catch (err) {
            setError(err.message || "Google orqali kirishda xatolik yuz berdi.");
          } finally {
            if (active) setBusy(false);
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true
      });

      const button = document.getElementById("sellway-google-button");
      if (button) {
        button.replaceChildren();
        window.google.accounts.id.renderButton(button, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "rectangular",
          text: "continue_with",
          width: Math.min(320, window.innerWidth - 72),
          logo_alignment: "left"
        });
      }
    };

    const refreshNonce = () => authApi.googleNonce()
      .then((result) => {
        if (!active) return;
        nonce = result.nonce;
        initialize();
      })
      .catch((err) => {
        if (active) setError(err.message || "Google login sessiyasini tayyorlab bo‘lmadi.");
      });

    refreshNonce();
    const timer = setInterval(refreshNonce, 240000);
    if (window.google?.accounts?.id) {
      initialize();
      return () => { active = false; clearInterval(timer); };
    }

    let script = document.getElementById("google-identity-services");
    const onLoad = () => initialize();
    if (!script) {
      script = document.createElement("script");
      script.id = "google-identity-services";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.addEventListener("load", onLoad, { once: true });
      document.head.appendChild(script);
    } else {
      script.addEventListener("load", onLoad, { once: true });
    }

    return () => {
      active = false;
      clearInterval(timer);
      script?.removeEventListener("load", onLoad);
    };
  }, [clientId, navigate, linking, googleLinked]);

  return <div className="identity-options">
    {googleLinked ? <small>Google hisobi bog‘langan</small> : <div id="sellway-google-button"/>}
    {error && <small role="status">{error}</small>}
    {telegramLinked ? <button className="secondary-button" type="button" onClick={async () => {
      try {
        await authApi.submit("telegram/identity", undefined, true, "DELETE");
        window.location.reload();
      } catch (err) { setTgError(err.message); }
    }}>Telegram orqali kirishni o‘chirish</button> :
    <button className="secondary-button" type="button" disabled={busy || !nonceTG} onClick={telegramLogin}>
      {linking ? "Telegram Login’ni bog‘lash" : "Telegram orqali kirish"}
    </button>}
    {tgError && <small role="alert">{tgError}</small>}
    {!telegramId && !telegramLinked && <small>Telegram Login sozlanmagan.</small>}
  </div>;
}

function AuthPage({ register = false }) {
  const navigate = useNavigate();
  const [link, setLink] = useState(() => /^#(verify|reset)=([a-zA-Z0-9]{64})$/.exec(location.hash));
  const [forgot, setForgot] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const mode = link?.[1] || (forgot ? "forgot" : register ? "register" : "login");
  const title = { login: "Tizimga kirish", register: "Sellway Pro’ni boshlang", verify: "Hisobni yaratish",
    reset: "Yangi parol", forgot: "Parolni tiklash" }[mode];
  useEffect(() => {
    if (link) history.replaceState(history.state, "", location.pathname);
  }, [link]);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    if (link) body.token = link[2];
    setBusy(true);
    setMessage("");
    try {
      const path = { verify: "verify-email", forgot: "forgot-password", reset: "reset-password" }[mode] || mode;
      const result = await authApi.submit(path, body);
      if (mode === "login") {
        navigate(result.telegram_verified ? "/dashboard" : "/verify-phone");
        return;
      }
      form.reset();
      setLink(null);
      setMessage(result.message);
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  return <div className={"login-page " + (register ? "auth-register" : "auth-login")}>
    <AuthAside register={register}/>
    <div className="login-form-wrap">
      <section className="login-card">
        <span className="eyebrow">{register ? "YANGI HISOB" : "XUSH KELIBSIZ"}</span>
        <h2>{title}</h2>
        {!link && !forgot && <Providers/>}
        {register && <p>Emailingizni tasdiqlash havolasi orqali ism va parolni belgilaysiz.</p>}
        <form className="email-auth" key={mode} onSubmit={submit}>
          {!link && <label>Email<input required name="email" type="email" autoComplete="email"/></label>}
          {mode === "verify" && <label>Ism<input name="name" autoComplete="name" maxLength={100} required/></label>}
          {(link || mode === "login") && <label>{link ? "Yangi parol (kamida 12 belgi)" : "Parol"}
            <input name="password" type="password" required minLength={link ? 12 : 1} autoComplete={link ? "new-password" : "current-password"}/></label>}
          {link && <label>Parolni takrorlang<input required name="password_confirmation" type="password" autoComplete="new-password"/></label>}
          <button disabled={busy} className="primary-button" type="submit">{busy ? "Kuting…" : link ? "Saqlash" : mode === "login" ? "Email orqali kirish" : "Havolani yuborish"}</button>
        </form>
        {message && <div className="auth-feedback" role="status">{message}</div>}
        {!register && <button className="auth-toggle" type="button" onClick={() => {
          setMessage(""); setForgot(!forgot && !link); setLink(null);
        }}>{forgot || link ? "Kirishga qaytish" : "Parolni unutdingizmi?"}</button>}
        <div className="auth-security-note"><ShieldCheck size={17}/>Telegram orqali birinchi kirishdan oldin uni profil sozlamalarida bog‘lang.</div>
        <div className="auth-links">{register ? <Link to="/login">Kirish</Link> : <Link to="/register">Ro‘yxatdan o‘tish</Link>}</div>
        {!register && !link && !forgot && <Link className="secondary-button login-submit" to="/dashboard">Demo panelni ko‘rish</Link>}
      </section>
    </div>
  </div>;
}

export function LoginPage() { return <AuthPage/>; }
export function RegisterPage() { return <AuthPage register/>; }
