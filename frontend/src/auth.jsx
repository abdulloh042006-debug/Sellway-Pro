import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, ArrowRight, CheckCircle2, Eye, EyeOff, Send, ShieldCheck } from "lucide-react";
import { authApi } from "./auth-api";

function Brand() {
  return <Link to="/" className="brand-lockup"><span className="brand-mark"><Activity size={20}/></span>SELLWAY<span className="brand-mini">PRO</span></Link>;
}
function AuthAside({ register = false }) {
  return <aside className="login-aside">
    <Brand/>
    <div>
      <span className="eyebrow">SELLWAY · MARKETPLACE BOSHQARUVI</span>
      <h1>{register ? <>Savdoni emas,<br/>biznesni boshqaring.</> : <>Raqamlaringiz<br/>bir joyda.</>}</h1>
      <p>{register ? "Mahsulotlar, buyurtmalar, ombor, moliya va jamoa — barchasi yagona boshqaruv tizimida." : "Email va parol orqali tizimga kiring yoki demo panelni ko‘ring."}</p>
      <div className="auth-benefits">
        {["SKU bo‘yicha foyda va tannarx", "Buyurtmalar FBO / FBS / DBS", "Ombor, moliya va hisobotlar", "Jamoa va vazifalarni boshqarish"].map((item) =>
          <span key={item}><CheckCircle2 size={16}/>{item}</span>
        )}
      </div>
    </div>
    <span className="login-footnote">Sellway Pro · Uzum seller boshqaruvi</span>
  </aside>;
}
function saveDemoSession(name, email) {
  sessionStorage.setItem("sellway-demo-session", JSON.stringify({
    name: name || "Demo foydalanuvchi", email, mode: "demo", createdAt: new Date().toISOString()
  }));
}

export function LoginPage() {
  const navigate = useNavigate();
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [show,setShow] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Email manzilini to‘g‘ri kiriting.");
    if (!password) return setError("Parol maydonini to‘ldiring.");
    setBusy(true);
    try {
      const result = await authApi.login(email.trim(), password);
      if (result.email_verified && result.telegram_verified) navigate("/dashboard");
      else navigate("/verify-phone");
    } catch (err) {
      setError(err.code === "api_not_configured"
        ? "Haqiqiy kirish uchun backend manzili sozlanishi kerak. Hozir demo panelga kirishingiz mumkin."
        : err.message);
    } finally { setBusy(false); }
  };

  return <div className="login-page auth-login">
    <AuthAside/>
    <div className="login-form-wrap">
      <form className="login-card" onSubmit={submit}>
        <span className="eyebrow">XUSH KELIBSIZ</span>
        <h2>Tizimga kirish</h2>
        <p>Email va parolingiz yordamida hisobingizga kiring.</p>
        <label htmlFor="login-email">Email</label>
        <input id="login-email" type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="email@example.com" autoComplete="username" required/>
        <label htmlFor="login-password">Parol</label>
        <div className="password-field">
          <input id="login-password" type={show ? "text" : "password"} value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="Parolingiz" autoComplete="current-password" required/>
          <button type="button" onClick={()=>setShow(!show)} aria-label={show ? "Parolni yashirish" : "Parolni ko‘rsatish"}>{show ? <EyeOff size={16}/> : <Eye size={16}/>}</button>
        </div>
        {error && <div className="auth-feedback" role="status">{error}</div>}
        <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? "Tekshirilmoqda..." : "Kirish"} <ArrowRight size={17}/></button>
        <button className="secondary-button login-submit" type="button" onClick={()=>navigate("/dashboard")}>Demo panelga kirish</button>
        <div className="auth-links"><span>Hisobingiz yo‘qmi?</span><Link to="/register">Ro‘yxatdan o‘ting</Link></div>
        <small className="login-privacy">Haqiqiy hisobga kirish backend API orqali amalga oshadi. Demo panel alohida ishlaydi.</small>
      </form>
    </div>
  </div>;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [name,setName] = useState("");
  const [workspaceName,setWorkspaceName] = useState("");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [confirm,setConfirm] = useState("");
  const [show,setShow] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (name.trim().length < 2) return setError("Ism-familiyangizni kiriting.");
    if (workspaceName.trim().length < 2) return setError("Do‘kon yoki kompaniya nomini kiriting.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Email manzilini to‘g‘ri kiriting.");
    if (password.length < 12) return setError("Parol kamida 12 belgidan iborat bo‘lishi kerak.");
    if (password !== confirm) return setError("Parollar bir-biriga mos kelmadi.");
    setBusy(true);
    try {
      await authApi.register({ name: name.trim(), email: email.trim(), password, workspaceName: workspaceName.trim() });
      navigate("/verify-phone");
    } catch (err) {
      setError(err.code === "api_not_configured"
        ? "Ro‘yxatdan o‘tish uchun backend manzili sozlanishi kerak. Demo paneldan foydalanishingiz mumkin."
        : err.message);
    } finally { setBusy(false); }
  };

  return <div className="login-page auth-register">
    <AuthAside register/>
    <div className="login-form-wrap">
      <form className="login-card register-card" onSubmit={submit}>
        <span className="auth-trial"><ShieldCheck size={15}/> Sellway Pro hisobini yarating</span>
        <h2>Ro‘yxatdan o‘tish</h2>
        <p>Hisobingiz va ish maydoningizni yarating.</p>
        <label htmlFor="register-name">To‘liq ism</label>
        <input id="register-name" value={name} onChange={(e)=>setName(e.target.value)} placeholder="Ism va familiya" autoComplete="name" required/>
        <label htmlFor="register-workspace">Do‘kon yoki kompaniya nomi</label>
        <input id="register-workspace" value={workspaceName} onChange={(e)=>setWorkspaceName(e.target.value)} placeholder="Masalan, Asosiy do‘kon" required/>
        <label htmlFor="register-email">Email</label>
        <input id="register-email" type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" required/>
        <label htmlFor="register-password">Parol</label>
        <div className="password-field">
          <input id="register-password" type={show ? "text" : "password"} value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="Kamida 12 belgi" autoComplete="new-password" required/>
          <button type="button" onClick={()=>setShow(!show)} aria-label={show ? "Parolni yashirish" : "Parolni ko‘rsatish"}>{show ? <EyeOff size={16}/> : <Eye size={16}/>}</button>
        </div>
        <label htmlFor="register-confirm">Parolni tasdiqlang</label>
        <input id="register-confirm" type="password" value={confirm} onChange={(e)=>setConfirm(e.target.value)} placeholder="Parolni qayta kiriting" autoComplete="new-password" required/>
        {error && <div className="auth-feedback" role="status">{error}</div>}
        <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? "Hisob yaratilmoqda..." : "Ro‘yxatdan o‘tish"} <ArrowRight size={17}/></button>
        <div className="auth-links"><span>Hisobingiz bormi?</span><Link to="/login">Kirish</Link></div>
        <small className="login-privacy">Ro‘yxatdan o‘tish backend orqali hisob va do‘kon maydonini yaratadi. Email hamda Telegram tasdiqlashi talab qilinadi.</small>
      </form>
    </div>
  </div>;
}
