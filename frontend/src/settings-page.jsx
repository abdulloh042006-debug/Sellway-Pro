import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle, ArrowRight, Bell, CheckCircle2, CreditCard, Mail,
  RefreshCw, ShieldCheck, Store, UserRound, Users
} from "lucide-react";
import { authApi } from "./auth-api";
import { marketplaceApi } from "./marketplace-api";

const sections = [
  ["Profil", UserRound],
  ["Do‘konlar", Store],
  ["Jamoa", Users],
  ["Marketplace ulanishi", ShieldCheck],
  ["Bildirishnomalar", Bell],
  ["Tarif va obuna", CreditCard]
];

const money = (value) => new Intl.NumberFormat("uz-UZ").format(Number(value || 0)) + " so‘m";
const collection = (value) => Array.isArray(value?.data) ? value.data : Array.isArray(value) ? value : [];
const featureLabels = {
  own_shop: "Marketplace do‘konini ulash",
  analytics: "Analitika",
  ai_analyst: "AI tahlil",
  abc_xyz: "ABC / XYZ tahlili",
  stock_intelligence: "Ombor tahlili",
  exports: "Hisobot eksporti",
  market_intelligence: "Bozor tahlili",
  advanced_ai: "Kengaytirilgan AI"
};

function normalizeCatalog(value) {
  return Object.entries(value || {}).map(([code, item]) => ({ code, ...item }));
}

export function SettingsPage() {
  const [active, setActive] = useState("Profil");
  const [accountStatus, setAccountStatus] = useState(authApi.isAuthenticated() ? "loading" : "demo");
  const [subscriptionStatus, setSubscriptionStatus] = useState(authApi.isAuthenticated() ? "loading" : "demo");
  const [catalogStatus, setCatalogStatus] = useState(authApi.isAuthenticated() ? "loading" : "demo");
  const [membersStatus, setMembersStatus] = useState("idle");
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(sessionStorage.getItem("sellway_workspace_id") || "");
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [addons, setAddons] = useState([]);
  const [members, setMembers] = useState([]);
  const [memberError, setMemberError] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!authApi.isAuthenticated()) {
        setAccountStatus("demo");
        setSubscriptionStatus("demo");
        setCatalogStatus("demo");
        return;
      }

      setAccountStatus("loading");
      try {
        const result = await authApi.refresh();
        if (!mounted) return;
        const available = collection(result.workspaces);
        setUser(result.user || null);
        setWorkspaces(available);
        setActiveWorkspaceId(sessionStorage.getItem("sellway_workspace_id") || String(available[0]?.id || ""));
        setAccountStatus("ready");
      } catch (err) {
        if (!mounted) return;
        setError(err.message || "Hisob ma’lumotlarini yuklab bo‘lmadi.");
        setAccountStatus("error");
      }

      try {
        const result = await authApi.plans();
        if (!mounted) return;
        setPlans(normalizeCatalog(result.plans));
        setAddons(normalizeCatalog(result.addons));
        setCatalogStatus("ready");
      } catch (err) {
        if (!mounted) return;
        setCatalogStatus("error");
      }

      try {
        const result = await marketplaceApi.subscription();
        if (!mounted) return;
        setSubscription(result?.data || null);
        setSubscriptionStatus("ready");
      } catch (err) {
        if (!mounted) return;
        setError((previous) => previous || err.message || "Obuna ma’lumotlarini yuklab bo‘lmadi.");
        setSubscriptionStatus("error");
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (accountStatus !== "ready" || active !== "Jamoa") return undefined;
    const controller = new AbortController();
    setMembersStatus("loading");
    setMemberError(null);
    marketplaceApi.workspaceMembers(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setMembers(collection(result));
      setMembersStatus("ready");
    }).catch((err) => {
      if (controller.signal.aborted || err.name === "AbortError") return;
      setMemberError(err);
      setMembersStatus("error");
    });
    return () => controller.abort();
  }, [accountStatus, active, activeWorkspaceId]);

  const changeWorkspace = async (event) => {
    const nextId = event.target.value;
    setError("");
    setNotice("");
    try {
      const selected = authApi.selectWorkspace(nextId, workspaces);
      setActiveWorkspaceId(String(selected.id));
      setBusy(true);
      setSubscriptionStatus("loading");
      const result = await marketplaceApi.subscription();
      setSubscription(result?.data || null);
      setSubscriptionStatus("ready");
      setNotice("Faol ish maydoni " + selected.name + " ga almashtirildi.");
    } catch (err) {
      setError(err.message || "Ish maydonini almashtirib bo‘lmadi.");
      setSubscriptionStatus("error");
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await authApi.resendEmailVerification();
      setNotice("Tasdiqlash xati yuborish so‘rovi qabul qilindi. Email pochtangizni tekshiring.");
    } catch (err) {
      setError(err.message || "Tasdiqlash xatini yuborib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const heading = active === "Profil" ? "Hisob profili"
    : active === "Do‘konlar" ? "Ish maydonlari"
    : active === "Jamoa" ? "Jamoa a’zolari"
    : active === "Marketplace ulanishi" ? "Marketplace integratsiyalari"
    : active === "Bildirishnomalar" ? "Bildirishnomalar"
    : "Tarif va obuna";

  return <div className="page-stack">
    <div className="page-title-row">
      <div className="page-title-copy">
        <div className="eyebrow">HISOB BOSHQARUVI</div>
        <h1>Sozlamalar</h1>
        <p>Profil, ish maydoni, jamoa, integratsiyalar va amaldagi tarif ma’lumotlari.</p>
      </div>
      <button className="outline-button" onClick={() => window.location.reload()} title="Sahifani yangilash">
        <RefreshCw size={15}/> Yangilash
      </button>
    </div>

    {notice && <div className="settings-live-notice success"><CheckCircle2 size={17}/>{notice}</div>}
    {error && <div className="settings-live-notice error"><AlertCircle size={17}/>{error}</div>}

    <div className="settings-layout panel settings-live-layout">
      <aside className="settings-nav" aria-label="Sozlamalar bo‘limlari">
        {sections.map(([label, Icon]) => <button
          className={active === label ? "active" : ""}
          key={label}
          onClick={() => { setActive(label); setError(""); setNotice(""); }}
        ><Icon size={16}/>{label}</button>)}
      </aside>

      <section className="settings-content settings-live-content">
        <h2>{heading}</h2>
        {accountStatus === "loading" && <div className="empty-state"><RefreshCw size={22}/><b>Hisob ma’lumotlari tekshirilmoqda</b></div>}
        {accountStatus === "demo" && <div className="settings-live-card">
          <div className="settings-live-icon"><ShieldCheck size={22}/></div>
          <b>Hozir demo rejimdasiz</b>
          <p>Bu brauzerda haqiqiy Sellway hisob sessiyasi topilmadi. Shu sabab profil, do‘konlar, jamoa va obuna bo‘yicha hech qanday soxta ma’lumot ko‘rsatilmaydi.</p>
          <Link className="primary-button" to="/login">Haqiqiy hisobga kirish <ArrowRight size={15}/></Link>
        </div>}

        {accountStatus === "error" && <div className="settings-live-card">
          <b>Hisobni tekshirish muvaffaqiyatsiz</b>
          <p>Seans muddati tugagan bo‘lishi mumkin. Qayta kirib ko‘ring.</p>
          <Link className="primary-button" to="/login">Kirish sahifasi <ArrowRight size={15}/></Link>
        </div>}

        {accountStatus === "ready" && active === "Profil" && <div className="settings-live-stack">
          <div className="settings-live-card">
            <div className="settings-live-field"><span>To‘liq ism</span><b>{user?.name || "—"}</b></div>
            <div className="settings-live-field"><span>Email manzil</span><b>{user?.email || "—"}</b></div>
            <div className="settings-live-field"><span>Email tasdiqlash</span><b className={user?.email_verified_at ? "live-status success" : "live-status warning"}>{user?.email_verified_at ? "Tasdiqlangan" : "Tasdiqlanmagan"}</b></div>
            <div className="settings-live-field"><span>Hisob ID</span><b>{user?.id || "—"}</b></div>
            {!user?.email_verified_at && <button className="outline-button" onClick={resendVerification} disabled={busy}><Mail size={15}/>{busy ? "Yuborilmoqda..." : "Tasdiqlash xatini yuborish"}</button>}
          </div>
          <p className="settings-live-help">Profil nomi va emailni o‘zgartirish API’si hali qo‘shilmagan. Shuning uchun bu maydonlar hisobdan o‘qiladi va o‘zgartirib saqlashga ruxsat berilmaydi.</p>
          <Link to="/verify-phone" className="subtle-link">Email va Telegram tasdiqlash holati <ArrowRight size={14}/></Link>
        </div>}

        {accountStatus === "ready" && active === "Do‘konlar" && <div className="settings-live-stack">
          <div className="settings-live-card">
            <label className="settings-live-select-label" htmlFor="active-workspace">Faol ish maydoni</label>
            <select id="active-workspace" value={activeWorkspaceId} onChange={changeWorkspace} disabled={busy || workspaces.length === 0}>
              {workspaces.map((workspace) => <option key={workspace.id} value={String(workspace.id)}>{workspace.name} · {workspace.role || "a’zo"}</option>)}
            </select>
            <div className="settings-live-field"><span>Jami ish maydonlari</span><b>{workspaces.length}</b></div>
            <div className="settings-live-field"><span>Joriy tanlov</span><b>{workspaces.find((workspace) => String(workspace.id) === activeWorkspaceId)?.name || "—"}</b></div>
          </div>
          <p className="settings-live-help">Ish maydoni tanlovi faqat ushbu brauzer sessiyasida saqlanadi. Har bir API so‘rovi tanlangan ish maydoni ID’si bilan yuboriladi.</p>
        </div>}

        {accountStatus === "ready" && active === "Jamoa" && <div className="settings-live-stack">
          {membersStatus === "loading" && <div className="empty-state"><RefreshCw size={22}/><b>Jamoa ma’lumotlari yuklanmoqda</b></div>}
          {membersStatus === "error" && <div className="settings-live-card">
            <b>Jamoa ro‘yxatini ko‘rish imkoni bo‘lmadi</b>
            <p>{memberError?.status === 403
              ? "Bu bo‘lim uchun email va Telegram tasdiqlangan bo‘lishi hamda joriy workspace’da egasi yoki admin huquqi kerak."
              : memberError?.message || "Server javob bermadi."}</p>
          </div>}
          {membersStatus === "ready" && <div className="settings-live-card">
            <div className="settings-live-field"><span>Jamoa a’zolari</span><b>{members.length}</b></div>
            {members.length ? <div className="table-wrap settings-team-table">
              <table>
                <thead><tr><th>Ism</th><th>Email</th><th>Rol</th></tr></thead>
                <tbody>{members.map((member) => <tr key={member.user_id}>
                  <td>{member.name || "—"}</td><td>{member.email || "—"}</td><td>{member.role || "—"}</td>
                </tr>)}</tbody>
              </table>
            </div> : <div className="empty-state"><Users size={22}/><b>Jamoa a’zolari topilmadi</b></div>}
          </div>}
          <p className="settings-live-help">Jamoa ro‘yxati faqat ko‘rish uchun. Taklif yuborish, rolni almashtirish va a’zoni olib tashlash API’lari hali mavjud emas.</p>
        </div>}

        {accountStatus === "ready" && active === "Marketplace ulanishi" && <div className="settings-live-card">
          <div className="settings-live-icon"><Store size={22}/></div>
          <b>Uzum Seller ulanishi</b>
          <p>API tokenni faqat o‘zingizning hisobingiz orqali Integratsiyalar sahifasida kiriting. Sellway hozircha faqat o‘qish va hisobot sinxronizatsiyasini qo‘llaydi.</p>
          <Link className="primary-button" to="/dashboard/integrations">Integratsiyalarni ochish <ArrowRight size={15}/></Link>
        </div>}

        {accountStatus === "ready" && active === "Bildirishnomalar" && <div className="settings-live-card">
          <div className="settings-live-icon"><Bell size={22}/></div>
          <b>Bildirishnoma sozlamalari hali API’ga ulanmagan</b>
          <p>Qoldiq, buyurtma va moliyaviy ogohlantirishlar uchun server tomonda foydalanuvchi afzalliklarini saqlash funksiyasi kerak. Hozircha bu yerda o‘zgarishlar saqlanmaydi.</p>
          <Link className="subtle-link" to="/dashboard/integrations">Telegram integratsiyasini tekshirish <ArrowRight size={14}/></Link>
        </div>}

        {accountStatus === "ready" && active === "Tarif va obuna" && <div className="settings-live-stack">
          {subscriptionStatus === "loading" && <div className="empty-state"><RefreshCw size={22}/><b>Obuna ma’lumoti yuklanmoqda</b></div>}
          {subscriptionStatus === "error" && <div className="settings-live-card"><b>Obuna ma’lumotini olish imkoni bo‘lmadi</b><p>{error || "Server javob bermadi."}</p></div>}
          {subscriptionStatus === "ready" && subscription && <div className="settings-live-card">
            <div className="settings-live-field"><span>Amaldagi tarif</span><b>{subscription.plan_name || subscription.plan_code}</b></div>
            <div className="settings-live-field"><span>Holat</span><b className={subscription.active ? "live-status success" : "live-status warning"}>{subscription.active ? "Faol" : subscription.status || "Faol emas"}</b></div>
            <div className="settings-live-field"><span>Tarif narxi</span><b>{money(subscription.price_uzs)}</b></div>
            <div className="settings-live-field"><span>Ma’lumotlar tarixi</span><b>{subscription.history_days || "—"} kun</b></div>
            {subscription.trial_ends_at && <div className="settings-live-field"><span>Sinov muddati tugashi</span><b>{new Date(subscription.trial_ends_at).toLocaleString("uz-UZ")}</b></div>}
            {subscription.valid_until && <div className="settings-live-field"><span>Amal qilish muddati</span><b>{new Date(subscription.valid_until).toLocaleString("uz-UZ")}</b></div>}
            {subscription.features && <div className="settings-live-features"><b>Tarif imkoniyatlari</b>{Object.entries(subscription.features).map(([key, enabled]) => <span key={key}><CheckCircle2 size={14}/>{featureLabels[key] || key.replaceAll("_", " ")}: {enabled ? "mavjud" : "yo‘q"}</span>)}</div>}
          </div>}
          {catalogStatus === "loading" && <div className="empty-state"><RefreshCw size={18}/><b>Tariflar ro‘yxati yuklanmoqda</b></div>}
          {catalogStatus === "ready" && <div className="settings-plan-section">
            <h3>Mavjud tariflar</h3>
            <div className="settings-plan-grid">{plans.map((plan) => <article className={"settings-plan-card" + (plan.code === subscription?.plan_code ? " current" : "")} key={plan.code}>
              <div className="settings-plan-heading"><b>{plan.name || plan.code}</b>{plan.code === subscription?.plan_code && <span>Joriy tarif</span>}</div>
              <strong className="settings-plan-price">{money(plan.price_uzs)}</strong>
              <small>Konfiguratsiyadagi narx</small>
              <div className="settings-plan-limits">{plan.history_days || 0} kun tarix · {plan.limits?.shops ?? "—"} do‘kon · {plan.limits?.team_members ?? "—"} a’zo</div>
              <div className="settings-live-features">{Object.entries(plan.features || {}).filter(([, enabled]) => enabled).slice(0, 5).map(([key]) => <span key={key}><CheckCircle2 size={14}/>{featureLabels[key] || key.replaceAll("_", " ")}</span>)}</div>
            </article>)}</div>
          </div>}
          {catalogStatus === "error" && <p className="settings-live-help">Tariflar katalogini yuklab bo‘lmadi. Keyinroq qayta urinib ko‘ring.</p>}
          {addons.length > 0 && catalogStatus === "ready" && <div className="settings-live-card">
            <b>Qo‘shimcha imkoniyatlar</b>
            {addons.map((addon) => <div className="settings-live-field" key={addon.code}><span>{addon.name || addon.code}</span><b>{money(addon.price_uzs)}</b></div>)}
          </div>}
          <p className="settings-live-help">Bu katalog narx va imkoniyatlarni ko‘rsatadi, xarid qilmaydi. Checkout, to‘lovni tasdiqlash, qaytarish va avtomatik uzaytirish hali ulanmagan; bu sahifadan pul yechilmaydi.</p>
        </div>}
      </section>
    </div>
  </div>;
}
