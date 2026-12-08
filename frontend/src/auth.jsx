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
      <p>Google hisobingiz bilan xavfsiz kiring. Hisobingizni himoyalash uchun Telegram botga bir martalik kod yuboriladi.</p>
      <div className="auth-benefits">
        {["SKU bo‘yicha foyda va tannarx", "Buyurtmalar FBO / FBS / DBS", "Ombor, moliya va hisobotlar", "Jamoa va vazifalarni boshqarish"].map((item) =>
          <span key={item}><CheckCircle2 size={16}/>{item}</span>
        )}
      </div>
    </div>
    <span className="login-footnote">Sellway Pro · Uzum seller boshqaruvi</span>
  </aside>;
}

function GoogleAuthPage({ register = false }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

  useEffect(() => {
    if (!clientId) {
      setError("Google Client ID frontend hosting sozlamasiga hali kiritilmagan.");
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
          width: 320,
          logo_alignment: "left"
        });
      }
    };

    authApi.googleNonce()
      .then((result) => {
        if (!active) return;
        nonce = result.nonce;
        initialize();
      })
      .catch((err) => {
        if (active) setError(err.message || "Google login sessiyasini tayyorlab bo‘lmadi.");
      });

    if (window.google?.accounts?.id) {
      initialize();
      return () => { active = false; };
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
      script?.removeEventListener("load", onLoad);
    };
  }, [clientId, navigate]);

  return <div className={"login-page " + (register ? "auth-register" : "auth-login")}>
    <AuthAside register={register}/>
    <div className="login-form-wrap">
      <section className="login-card">
        <span className="eyebrow">{register ? "YANGI HISOB" : "XUSH KELIBSIZ"}</span>
        <h2>{register ? "Sellway Pro’ni boshlang" : "Tizimga kirish"}</h2>
        <p>Google hisobingizni tanlang. Alohida parol yaratish shart emas.</p>
        <div className="auth-google-wrap">
          <div id="sellway-google-button" />
          {busy && <span className="auth-google-status">Google hisobingiz tekshirilmoqda...</span>}
        </div>
        {error && <div className="auth-feedback" role="status">{error}</div>}
        <div className="auth-security-note"><ShieldCheck size={17}/> Keyingi bosqichda Telegram botga yuborilgan 6 xonali kod bilan tasdiqlaysiz.</div>
        <div className="auth-links">
          {register ? <><span>Hisobingiz bormi?</span><Link to="/login">Kirish</Link></> : <><span>Yangi foydalanuvchimisiz?</span><Link to="/register">Ro‘yxatdan o‘tish</Link></>}
        </div>
        {!register && <button className="secondary-button login-submit" type="button" onClick={() => navigate("/dashboard")}>Demo panelni ko‘rish</button>}
        <small className="login-privacy">Google login va Telegram tasdiqlashi orqali himoyalangan kirish.</small>
      </section>
    </div>
  </div>;
}

export function LoginPage() {
  return <GoogleAuthPage/>;
}

export function RegisterPage() {
  return <GoogleAuthPage register/>;
}
