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
  const [billing, setBilling] = useState({ annual_billing_months_charged: 10, maximum_months: 1200 });
  const [paymentMethod, setPaymentMethod] = useState(null);
  const [paymentMethodStatus, setPaymentMethodStatus] = useState(authApi.isAuthenticated() ? "loading" : "demo");
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [paymentRequestsStatus, setPaymentRequestsStatus] = useState("idle");
  const [selectedPlan, setSelectedPlan] = useState("start");
  const [durationMonths, setDurationMonths] = useState("1");
  const [lifetime, setLifetime] = useState(false);
  const [senderName, setSenderName] = useState("");
  const [transferReference, setTransferReference] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [paymentError, setPaymentError] = useState("");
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
        setBilling(result.billing || { annual_billing_months_charged: 10, maximum_months: 1200 });
        setCatalogStatus("ready");
      } catch (err) {
        if (!mounted) return;
        setCatalogStatus("error");
      }

      try {
        const result = await marketplaceApi.subscription();
        if (!mounted) return;
        setSubscription(result?.data || null);
        setSelectedPlan(result?.data?.plan_code || "start");
        setSubscriptionStatus("ready");
      } catch (err) {
        if (!mounted) return;
        setError((previous) => previous || err.message || "Obuna ma’lumotlarini yuklab bo‘lmadi.");
        setSubscriptionStatus("error");
      }

      try {
        const result = await marketplaceApi.paymentMethod();
        if (!mounted) return;
        setPaymentMethod(result?.data || null);
        setPaymentMethodStatus("ready");
      } catch {
        if (!mounted) return;
        setPaymentMethodStatus("error");
      }

      try {
        const result = await marketplaceApi.paymentRequests();
        if (!mounted) return;
        setPaymentRequests(collection(result));
        setPaymentRequestsStatus("ready");
      } catch {
        if (!mounted) return;
        setPaymentRequestsStatus("error");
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
      const [subscriptionResult, methodResult, requestResult] = await Promise.all([
        marketplaceApi.subscription(),
        marketplaceApi.paymentMethod(),
        marketplaceApi.paymentRequests()
      ]);
      setSubscription(subscriptionResult?.data || null);
      setSelectedPlan(subscriptionResult?.data?.plan_code || "start");
      setSubscriptionStatus("ready");
      setPaymentMethod(methodResult?.data || null);
      setPaymentMethodStatus("ready");
      setPaymentRequests(collection(requestResult));
      setPaymentRequestsStatus("ready");
      setNotice("Faol ish maydoni " + selected.name + " ga almashtirildi.");
    } catch (err) {
      setError(err.message || "Ish maydonini almashtirib bo‘lmadi.");
      setSubscriptionStatus("error");
    } finally {
      setBusy(false);
    }
  };

  const selectedPlanDetails = plans.find((plan) => plan.code === selectedPlan);
  const safeDurationMonths = Math.min(
    Number(billing.maximum_months || 1200),
    Math.max(1, Math.trunc(Number(durationMonths) || 1))
  );
  const lifetimePrice = Number(selectedPlanDetails?.lifetime_price_uzs || 0);
  const annualMonthsCharged = Number(billing.annual_billing_months_charged || 10);
  const billableMonths = Math.floor(safeDurationMonths / 12) * annualMonthsCharged + (safeDurationMonths % 12);
  const selectedAmount = lifetime
    ? lifetimePrice
    : Number(selectedPlanDetails?.price_uzs || 0) * billableMonths;
  const selectedTermLabel = lifetime
    ? "Umrbod"
    : safeDurationMonths + " oy";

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

  const submitPaymentRequest = async (event) => {
    event.preventDefault();
    setPaymentBusy(true);
    setPaymentError("");
    setPaymentNotice("");
    try {
      const result = await marketplaceApi.createPaymentRequest({
        plan_code: selectedPlan,
        duration_months: lifetime ? null : Number(durationMonths),
        sender_name: senderName,
        transfer_reference: transferReference
      });
      setPaymentRequests((previous) => [result.data, ...previous]);
      setPaymentRequestsStatus("ready");
      setSenderName("");
      setTransferReference("");
      setPaymentNotice(result.message || "To‘lov so‘rovi tekshiruvga yuborildi.");
    } catch (err) {
      setPaymentError(err.message || "To‘lov so‘rovini yuborib bo‘lmadi.");
    } finally {
      setPaymentBusy(false);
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
            {subscription.valid_until
              ? <div className="settings-live-field"><span>Amal qilish muddati</span><b>{new Date(subscription.valid_until).toLocaleString("uz-UZ")}</b></div>
              : subscription.active && <div className="settings-live-field"><span>Amal qilish muddati</span><b>Umrbod</b></div>}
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
              <button type="button" className={selectedPlan === plan.code ? "primary-button settings-plan-select" : "outline-button settings-plan-select"} onClick={() => { setSelectedPlan(plan.code); setLifetime(false); setPaymentNotice(""); setPaymentError(""); }}>{selectedPlan === plan.code ? "Tanlangan tarif" : "Shu tarifni tanlash"}</button>
            </article>)}</div>
          </div>}
          {catalogStatus === "error" && <p className="settings-live-help">Tariflar katalogini yuklab bo‘lmadi. Keyinroq qayta urinib ko‘ring.</p>}
          {addons.length > 0 && catalogStatus === "ready" && <div className="settings-live-card">
            <b>Qo‘shimcha imkoniyatlar</b>
            {addons.map((addon) => <div className="settings-live-field" key={addon.code}><span>{addon.name || addon.code}</span><b>{money(addon.price_uzs)}</b></div>)}
          </div>}

          <div className="settings-payment-panel">
            <div className="settings-payment-heading">
              <div>
                <h3>Kartaga to‘g‘ridan-to‘g‘ri to‘lov</h3>
                <p>Tanlangan tarif uchun pul o‘tkazing, keyin bank tranzaksiya raqamini yuboring</p>
              </div>
              <span className="settings-payment-manual-tag">Qo‘lda tekshiriladi</span>
            </div>
            {paymentMethodStatus === "loading" && <div className="empty-state"><RefreshCw size={18}/><b>Karta ma’lumotlari tekshirilmoqda</b></div>}
            {paymentMethodStatus === "error" && <p className="settings-live-help">To‘lov sozlamalarini serverdan olish imkoni bo‘lmadi.</p>}
            {paymentMethodStatus === "ready" && !paymentMethod?.configured && <div className="settings-live-card">
              <b>Karta ma’lumotlari hali kiritilmagan</b>
              <p>Admin Render serveriga karta raqami, karta egasi va bank nomini kiritgach, shu yerda ko‘rinadi. Hozircha pul o‘tkazmang.</p>
            </div>}
            {paymentMethodStatus === "ready" && paymentMethod?.configured && <>
              <div className="settings-payment-card">
                <div className="settings-payment-meta">{paymentMethod.bank || "Bank kartasi"} · UZS</div>
                <div className="settings-payment-number">{paymentMethod.card_number}</div>
                <div className="settings-payment-card-bottom">
                  <div><small>KARTA EGASI</small><b>{paymentMethod.cardholder}</b></div>
                  <button type="button" className="outline-button" onClick={() => navigator.clipboard?.writeText(paymentMethod.card_number)}>Kartani nusxalash</button>
                </div>
                {paymentMethod.instructions && <p>{paymentMethod.instructions}</p>}
              </div>
              {paymentRequests.some((item) => item.status === "pending") && <div className="settings-payment-pending"><RefreshCw size={16}/> Sizda to‘lov so‘rovi tekshiruvda. Yangi so‘rov yuborish uchun avval mavjud so‘rov ko‘rib chiqilishi kerak.</div>}
              <form className="settings-payment-form" onSubmit={submitPaymentRequest}>
                <div className="settings-payment-selected">
                  <span>Tanlangan tarif va muddat</span>
                  <b>{selectedPlanDetails?.name || selectedPlan} · {selectedTermLabel}</b>
                  <b>{money(selectedAmount)}</b>
                  {!lifetime && safeDurationMonths >= 12 && <small>{Math.floor(safeDurationMonths / 12)} to‘liq yil uchun har 12 oylik davrning 10 oyi hisoblanadi.</small>}
                </div>
                <div className="settings-duration-controls">
                  <label>Obuna muddati (oy)
                    <input
                      type="number"
                      min="1"
                      max={Number(billing.maximum_months || 1200)}
                      step="1"
                      value={durationMonths}
                      onChange={(event) => { setDurationMonths(event.target.value); setLifetime(false); }}
                      disabled={lifetime}
                      required={!lifetime}
                    />
                  </label>
                  <label className="settings-duration-lifetime">
                    <input
                      type="checkbox"
                      checked={lifetime}
                      disabled={lifetimePrice <= 0}
                      onChange={(event) => setLifetime(event.target.checked)}
                    />
                    <span>Umrbod foydalanish</span>
                    <small>{lifetimePrice > 0 ? money(lifetimePrice) : "Umrbod narx admin tomonidan sozlanmagan"}</small>
                  </label>
                </div>
                <p className="settings-live-help">Muddatni 1 oydan 1 200 oygacha tanlang. Umrbod tarif faqat unga alohida narx belgilangandan keyin to‘lovga yuboriladi.</p>
                <label>Karta egasining ismi
                  <input value={senderName} onChange={(event) => setSenderName(event.target.value)} minLength={3} maxLength={120} required placeholder="Pul yuborgan shaxs ismi"/>
                </label>
                <label>Bank tranzaksiya ID yoki to‘lov izohi
                  <input value={transferReference} onChange={(event) => setTransferReference(event.target.value)} minLength={3} maxLength={120} required placeholder="Tranzaksiya raqami"/>
                </label>
                <p className="settings-live-help">Karta PIN-kodi, CVV yoki SMS tasdiqlash kodini hech qachon kiritmang. Faqat pul o‘tkazmasi amalga oshgach bank bergan tranzaksiya raqamini yozing.</p>
                {paymentError && <div className="settings-live-notice error"><AlertCircle size={16}/>{paymentError}</div>}
                {paymentNotice && <div className="settings-live-notice success"><CheckCircle2 size={16}/>{paymentNotice}</div>}
                <button type="submit" className="primary-button" disabled={paymentBusy || paymentRequests.some((item) => item.status === "pending") || !selectedPlan || selectedAmount <= 0 || (!lifetime && (Number(durationMonths) !== safeDurationMonths || Number(durationMonths) < 1 || Number(durationMonths) > Number(billing.maximum_months || 1200))) || !senderName.trim() || !transferReference.trim()}>
                  {paymentBusy ? "Yuborilmoqda..." : "To‘lovni tekshiruvga yuborish"}
                </button>
              </form>
            </>}
            {paymentRequestsStatus === "ready" && paymentRequests.length > 0 && <div className="settings-payment-history">
              <h4>To‘lov so‘rovlari</h4>
              {paymentRequests.map((item) => <div className="settings-payment-history-item" key={item.id}>
                <div><b>#{item.id} · {item.plan_code} · {item.duration_months === null ? "Umrbod" : (item.duration_months || 1) + " oy"}</b><small>{money(item.amount_uzs)} · {new Date(item.created_at).toLocaleString("uz-UZ")}</small></div>
                <span className={"live-status " + (item.status === "approved" ? "success" : item.status === "rejected" ? "warning" : "pending")}>{item.status === "approved" ? "Tasdiqlangan" : item.status === "rejected" ? "Rad etilgan" : "Tekshiruvda"}</span>
                {item.review_note && <small>{item.review_note}</small>}
              </div>)}
            </div>}
          </div>
          <p className="settings-live-help">Pul bank orqali tekshiriladi. Foydalanuvchi yuborgan ma’lumot obunani avtomatik faollashtirmaydi; faqat to‘lov hisobga tushgani tekshirilgandan keyin admin uni tasdiqlaydi.</p>
        </div>}
      </section>
    </div>
  </div>;
}
