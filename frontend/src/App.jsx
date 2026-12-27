import React, { useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  Activity, Archive, BarChart3, Search, Boxes, CalendarClock, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, ClipboardList, CreditCard, FileBarChart,
  FileText, Home, Layers, LogOut, Megaphone, Menu, MessageCircle, MessageSquare,
  Package, PlugZap, Settings, ShieldCheck, ShoppingCart, Sparkles, Store,
  Sun, Moon, Wallet, X, Users
} from "lucide-react";
import { pageConfigs } from "./data";
import { UIContext } from "./context";
import { authApi } from "./auth-api";
import { SidebarBrand } from "./brand";
import { periods } from "./sales-period";
import { normalize } from "./seller-rules";
const LandingPage = React.lazy(() => import("./landing.jsx").then((module) => ({ default: module.LandingPage })));
const DataPage = React.lazy(() => import("./pages").then((module) => ({ default: module.DataPage })));
const ChatPage = React.lazy(() => import("./pages").then((module) => ({ default: module.ChatPage })));
const IntegrationsPage = React.lazy(() => import("./pages").then((module) => ({ default: module.IntegrationsPage })));
const AssistantPage = React.lazy(() => import("./seller-assistant.jsx").then((module) => ({ default: module.AssistantPage })));
const SettingsPage = React.lazy(() => import("./settings-page").then((module) => ({ default: module.SettingsPage })));
const SupportPage = React.lazy(() => import("./pages").then((module) => ({ default: module.SupportPage })));
const NotFoundPage = React.lazy(() => import("./pages").then((module) => ({ default: module.NotFoundPage })));
const LoginPage = React.lazy(() => import("./auth.jsx").then((module) => ({ default: module.LoginPage })));
const RegisterPage = React.lazy(() => import("./auth.jsx").then((module) => ({ default: module.RegisterPage })));
const VerifyPhonePage = React.lazy(() => import("./verify.jsx").then((module) => ({ default: module.VerifyPhonePage })));
const AnalyticsPage = React.lazy(() => import("./analytics.jsx").then((module) => ({ default: module.AnalyticsPage })));
const LiveDashboardHome = React.lazy(() => import("./live-pages.jsx").then((module) => ({ default: module.LiveDashboardHome })));
const LiveProductsPage = React.lazy(() => import("./live-pages.jsx").then((module) => ({ default: module.LiveProductsPage })));
const LiveOrdersPage = React.lazy(() => import("./live-pages.jsx").then((module) => ({ default: module.LiveOrdersPage })));
const LiveFinancePage = React.lazy(() => import("./live-pages.jsx").then((module) => ({ default: module.LiveFinancePage })));
const LiveProfitPage = React.lazy(() => import("./live-pages.jsx").then((module) => ({ default: module.LiveProfitPage })));

const navItems = [
  { to: "/dashboard", label: "Bosh sahifa", icon: Home, end: true },
  { to: "/dashboard/ai", label: "Savdo yordamchisi", icon: Sparkles },
  { to: "/dashboard/tasks", label: "Vazifalar va jamoa", icon: ClipboardList },
  { to: "/dashboard/products", label: "Mahsulotlar", icon: Package },
  { to: "/dashboard/invoices", label: "Nakladnoylar", icon: FileText },
  { to: "/dashboard/orders", label: "Buyurtmalar", icon: ShoppingCart }
];

const navGroups = [
  { id: "finance", label: "Moliya", icon: Wallet, children: [
    { to: "/dashboard/finance", label: "Umumiy panel", icon: BarChart3 },
    { to: "/dashboard/finance/cash-flow", label: "Pul oqimi", icon: Activity },
    { to: "/dashboard/finance/profit", label: "Foyda tahlili", icon: Layers },
    { to: "/dashboard/finance/expenses", label: "Xarajatlar", icon: CreditCard },
    { to: "/dashboard/finance/payouts", label: "Uzum to‘lovlari", icon: Wallet },
    { to: "/dashboard/finance/tax", label: "Soliqlar", icon: FileBarChart }
  ]},
  { id: "customers", label: "Sharhlar va chatlar", icon: MessageSquare, children: [
    { to: "/dashboard/reviews", label: "Sharhlar", icon: MessageCircle },
    { to: "/dashboard/chats", label: "Xaridor chatlari", icon: MessageSquare },
    { to: "/dashboard/stats/reviews", label: "Reyting tahlili", icon: BarChart3 }
  ]},
  { id: "marketing", label: "Marketing", icon: Megaphone, children: [
    { to: "/dashboard/marketing", label: "Marketing markazi", icon: Megaphone },
    { to: "/dashboard/marketing/campaigns", label: "Aksiyalar", icon: Layers }
  ]}
];

const extraItems = [
  { to: "/dashboard/analytics", label: "Analytics markazi", icon: BarChart3 },
  { to: "/dashboard/stats", label: "Statistika", icon: BarChart3 },
  { to: "/dashboard/reports", label: "Hisobotlar", icon: FileBarChart },
  { to: "/dashboard/integrations", label: "Integratsiyalar", icon: PlugZap },
  { to: "/dashboard/settings", label: "Sozlamalar", icon: Settings },
  { to: "/dashboard/support", label: "Yordam markazi", icon: CircleHelp }
];

function Sidebar({ collapsed, mobileOpen, onToggle, onClose, onLogout, accountInfo }) {
  const location = useLocation();
  const activeGroup = navGroups.find(group => group.children.some(child => location.pathname === child.to))?.id;
  const [openGroups, setOpenGroups] = useState(activeGroup ? [activeGroup] : []);
  useEffect(() => {
    if (activeGroup) setOpenGroups(old => old.includes(activeGroup) ? old : [...old, activeGroup]);
  }, [activeGroup, location.pathname]);
  const toggleGroup = id => {
    if (collapsed) { onToggle(); setOpenGroups([id]); }
    else setOpenGroups(old => old.includes(id) ? old.filter(value => value !== id) : [...old, id]);
  };
  const linkClass = ({ isActive }) => "nav-link" + (isActive ? " active" : "");
  const renderLink = (item) => {
    const Icon = item.icon;
    return <NavLink key={item.to} to={item.to} end aria-label={item.label} className={linkClass} onClick={onClose} title={collapsed ? item.label : undefined}>
      <Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>
    </NavLink>;
  };

  return <>
    {mobileOpen && <button className="mobile-backdrop" onClick={onClose} aria-label="Menyuni yopish" />}
    <aside id="dashboard-sidebar" className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <div className="brand-row">
        {!collapsed && <SidebarBrand collapsed={false}/>}
        <button className="icon-button sidebar-collapse" onClick={onToggle} title={collapsed ? "Menyuni ochish" : "Menyuni yig‘ish"}>
          {collapsed ? <ChevronRight size={17}/> : <ChevronLeft size={17}/>}
        </button>
        <button type="button" className="icon-button mobile-close" onClick={onClose} aria-label="Asosiy menyuni yopish"><X size={18}/></button>
      </div>
      {!collapsed && <NavLink className="workspace-switch" to="/dashboard/settings" onClick={onClose}><div className="workspace-icon"><Store size={16}/></div><div><strong>{accountInfo.workspaceName}</strong><small>{accountInfo.isDemo ? "Demo rejim" : "Faol ish maydoni"}</small></div><ChevronRight size={15}/></NavLink>}
      <div className="sidebar-scroll">
        {!collapsed && <div className="nav-caption">ISH MAYDONI</div>}
        <nav className="nav-list">
          {navItems.map(renderLink)}
          {navGroups.map((group) => {
            const Icon = group.icon;
            const expanded = openGroups.includes(group.id);
            const active = group.children.some((child) => location.pathname === child.to || location.pathname.startsWith(child.to + "/"));
            return <div className="nav-group" key={group.id}>
              <button className={`nav-group-button ${active ? "group-active" : ""}`} aria-expanded={expanded && !collapsed} aria-label={group.label} onClick={() => toggleGroup(group.id)} title={collapsed ? group.label : undefined}>
                <Icon size={18} strokeWidth={1.8}/><span>{group.label}</span>{!collapsed && <ChevronDown className={expanded ? "chevron-open" : ""} size={15}/>}
              </button>
              {expanded && !collapsed && <div className="nav-children">{group.children.map(renderLink)}</div>}
            </div>;
          })}
          <div className="nav-divider" />
          {extraItems.map(renderLink)}
        </nav>
      </div>
      {!collapsed && <div className="sidebar-bottom">
        <NavLink to={accountInfo.isDemo ? "/login" : "/dashboard/settings"} onClick={onClose} className="plan-card"><div className="plan-icon"><ShieldCheck size={17}/></div><div><strong>{accountInfo.isDemo ? "Hisobga kirish" : "Hisob holati"}</strong><small>{accountInfo.isDemo ? "O‘z do‘koningizni ulang" : "Tarifni sozlamalarda ko‘ring"}</small></div><ChevronRight size={15}/></NavLink>
        <div className="sidebar-user"><div className="avatar">{accountInfo.initials}</div><div><strong>{accountInfo.userName}</strong><small>{accountInfo.isDemo ? "Demo rejim" : "SavdoPilot hisob"}</small></div><button className="icon-button" onClick={onLogout} title="Hisobdan chiqish" aria-label="Hisobdan chiqish"><LogOut size={16}/></button></div>
      </div>}
    </aside>
  </>;
}

const titleMap = {
  "/dashboard": "Bosh sahifa",
  "/dashboard/tasks": "Vazifalar va jamoa",
  "/dashboard/products": "Mahsulotlar",
  "/dashboard/invoices": "Nakladnoylar",
  "/dashboard/orders": "Buyurtmalar",
  "/dashboard/finance": "Moliya",
  "/dashboard/finance/cash-flow": "Pul oqimi",
  "/dashboard/finance/profit": "Foyda tahlili",
  "/dashboard/finance/expenses": "Xarajatlar",
  "/dashboard/finance/payouts": "Uzum to‘lovlari",
  "/dashboard/finance/tax": "Soliqlar",
  "/dashboard/reviews": "Sharhlar",
  "/dashboard/chats": "Xaridor chatlari",
  "/dashboard/marketing": "Marketing markazi",
  "/dashboard/marketing/campaigns": "Aksiyalar",
  "/dashboard/analytics": "Analytics markazi",
  "/dashboard/stats": "Statistika",
  "/dashboard/stats/reviews": "Sharhlar tahlili",
  "/dashboard/reports": "Hisobotlar",
  "/dashboard/integrations": "Integratsiyalar",
  "/dashboard/ai": "Savdo yordamchisi",
  "/dashboard/settings": "Sozlamalar",
  "/dashboard/support": "Yordam markazi",
  "/dashboard/business/compare": "Do‘konlar taqqoslanishi",
  "/dashboard/business/control": "Operatsion nazorat"
};

function RouteSearch({ onClose }) {
  const modal = React.useRef(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const matches = Object.entries(titleMap).filter(([, name]) => normalize(name).includes(normalize(query)));
  useEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    modal.current?.querySelector(".current")?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const go = path => { onClose(); navigate(path); };
  return <dialog className="route-search" ref={modal} aria-label="Bo‘lim qidirish" onCancel={onClose}
    onClick={event => { if (event.target === modal.current) onClose(); }}>
    <div className="route-filter"><Search size={20}/>
      <input autoFocus aria-label="Bo‘lim nomi" placeholder="Bo‘limni qidiring…" value={query}
        onChange={event => { setQuery(event.target.value); setActive(0); }}
        onKeyDown={event => {
          if (!matches.length) return;
          if (event.key === "Enter") go(matches[active][0]);
          if (["ArrowUp", "ArrowDown"].includes(event.key)) {
            event.preventDefault();
            setActive(i => (i + (event.key === "ArrowUp" ? -1 : 1) + matches.length) % matches.length);
          }
        }}/>
      <button className="icon-button" aria-label="Qidiruvni yopish" onClick={onClose}><X size={18}/></button>
    </div>
    <div className="route-results">
      {matches.map(([path, name], index) => <button key={path} className={index === active ? "current" : ""} onClick={() => go(path)}>{name}<ChevronRight size={16}/></button>)}
      {!matches.length && <p>Bo‘lim topilmadi. Boshqa nomni kiriting.</p>}
    </div>
  </dialog>;
}

function Topbar({ onMenu, mobileOpen, dark, onTheme, accountInfo }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { period, setPeriod, notify } = React.useContext(UIContext);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const periodBox = React.useRef(null);
  useEffect(() => {
    const outside = e => { if (!periodBox.current?.contains(e.target)) setPeriodOpen(false); };
    const keys = e => {
      if (e.key === "Escape") setPeriodOpen(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !mobileOpen) {
        e.preventDefault(); setPeriodOpen(false); setSearchOpen(true);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keys);
    };
  }, [mobileOpen]);
  const title = titleMap[location.pathname] || "SavdoPilot";
  return <header className="topbar">
    <div className="topbar-left">
      <button type="button" className="icon-button mobile-menu" onClick={onMenu} aria-label="Asosiy menyuni ochish" aria-expanded={mobileOpen} aria-controls="dashboard-sidebar"><Menu size={20}/></button>
      <div className="breadcrumb"><span>Boshqaruv</span><span className="crumb-sep">/</span><strong>{title}</strong></div>
    </div>
    <div className="topbar-actions">
      <button className="primary-button shop-shortcut" aria-label="Do‘konni ulash" onClick={() => {
        if (location.pathname === "/dashboard/integrations") {
          window.dispatchEvent(new CustomEvent("sellway:open-uzum-connect"));
        } else {
          navigate("/dashboard/integrations", { state: { openUzumGuide: true } });
        }
      }}><PlugZap size={17}/><span>Do‘konni ulash</span></button>
      <div className="period-wrap" ref={periodBox}>
        <button aria-expanded={periodOpen} className="period-button" onClick={() => setPeriodOpen(!periodOpen)}><CalendarClock size={16}/><span>{period}</span><ChevronDown size={14}/></button>
        {periodOpen && <div className="period-menu">{periods.map((p) => <button key={p} className={period===p?"selected":""} onClick={() => {setPeriod(p);setPeriodOpen(false);notify(p+" davri tanlandi");}}>{p}</button>)}</div>}
      </div>
      <button className="icon-button top-search" onClick={() => setSearchOpen(true)} aria-label="Bo‘lim qidirish" title="Bo‘lim qidirish (Ctrl+K)"><Search size={18}/></button>
      {searchOpen && <RouteSearch onClose={() => setSearchOpen(false)}/>}
      <button className="icon-button" onClick={onTheme} aria-label="Mavzuni almashtirish" aria-pressed={dark} title="Mavzuni almashtirish">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
      <div className="topbar-user"><div className="avatar">{accountInfo.initials}</div><div><strong>{accountInfo.userName}</strong><small>{accountInfo.isDemo ? "Demo rejim" : "SavdoPilot hisob"}</small></div></div>
    </div>
  </header>;
}

function readAccountInfo() {
  let user = {};
  try { user = JSON.parse(sessionStorage.getItem("sellway_user") || "{}"); } catch { user = {}; }
  const userName = user?.name || (authApi.isAuthenticated() ? "Sotuvchi" : "Demo foydalanuvchi");
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "SD";
  return {
    userName,
    initials,
    workspaceId: sessionStorage.getItem("sellway_workspace_id"),
    workspaceName: sessionStorage.getItem("sellway_workspace_name") || (authApi.isAuthenticated() ? "Ish maydoni" : "Demo do‘kon"),
    isDemo: !sessionStorage.getItem("sellway_access_token")
  };
}

function DashboardLayout() {
  const { pathname } = useLocation();
  const sample = Boolean(pageConfigs[pathname]) && !/^\/dashboard\/(products|orders|finance(\/(cash-flow|profit|expenses|payouts))?)$/.test(pathname)
    || ["/dashboard/support", "/dashboard/chats"].includes(pathname);
  const navigate = useNavigate();
  const [accountInfo, setAccountInfo] = useState(readAccountInfo);
  const [period, setPeriod] = useState(() => {
    const saved = sessionStorage.getItem("savdopilot-period");
    return periods.includes(saved) ? saved : "30 kun";
  });
  const [toast, setToast] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("savdopilot-theme") === "dark");
  useEffect(() => { localStorage.setItem("savdopilot-theme", dark ? "dark" : "light"); }, [dark]);
  useEffect(() => { sessionStorage.setItem("savdopilot-period", period); }, [period]);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 980px)");
    const resetMenu = () => { setMobileOpen(false); if (mobile.matches) setCollapsed(false); };
    mobile.addEventListener("change", resetMenu);
    return () => mobile.removeEventListener("change", resetMenu);
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement;
    document.querySelector(".mobile-close")?.focus();
    const key = e => { if (e.key === "Escape") setMobileOpen(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [mobileOpen]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = (titleMap[pathname] || "Boshqaruv") + " · SavdoPilot";
    return () => { document.title = "SavdoPilot — Marketplace boshqaruvi"; };
  }, [pathname]);
  const notify = (message) => {
    setToast(message);
    window.clearTimeout(window.__sellwayToast);
    window.__sellwayToast = window.setTimeout(() => setToast(""), 2800);
  };
  useEffect(() => {
    const refreshAccount = () => {
      const account = readAccountInfo();
      setAccountInfo(account);
      notify("Faol ish maydoni " + account.workspaceName + " ga almashtirildi.");
    };
    window.addEventListener("sellway:workspace-changed", refreshAccount);
    return () => window.removeEventListener("sellway:workspace-changed", refreshAccount);
  }, []);
  const logout = async () => {
    try {
      if (authApi.isAuthenticated()) await authApi.logout();
    } catch { /* authApi clears the local session even if the server is unavailable */ }
    setAccountInfo(readAccountInfo());
    notify("SavdoPilot sessiyasi yakunlandi.");
    navigate("/login");
  };
  if (!accountInfo.isDemo && sessionStorage.getItem("sellway_telegram_verified") === "false") {
    return <Navigate to="/verify-phone" replace/>;
  }
  return <UIContext.Provider value={{ period, setPeriod, notify, dark, isDemo: accountInfo.isDemo }}>
    <div className={`dashboard-shell ${dark ? "dark-mode" : ""}`}>
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onToggle={() => setCollapsed(!collapsed)} onClose={() => setMobileOpen(false)} onLogout={logout} accountInfo={accountInfo}/>
      <div className="dashboard-main" inert={mobileOpen}>
        <Topbar mobileOpen={mobileOpen} onMenu={() => setMobileOpen(true)} dark={dark} onTheme={() => setDark(!dark)} accountInfo={accountInfo}/>
        <main className="page-content">{(sample || accountInfo.isDemo) && <aside className="sample-banner">Demo rejimi · Namunaviy ma’lumotlar. O‘zgarishlar serverga saqlanmaydi.</aside>}
          <React.Suspense fallback={<div className="empty-state" role="status">Yuklanmoqda…</div>}><Outlet key={accountInfo.workspaceId}/></React.Suspense></main>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  </UIContext.Provider>;
}

export default function App() {
  return <React.Suspense fallback={<div className="empty-state">Sahifa yuklanmoqda...</div>}>
    <Routes>
    <Route path="/" element={<LandingPage/>}/>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/register" element={<RegisterPage/>}/>
    <Route path="/verify-phone" element={<VerifyPhonePage/>}/>
    <Route path="/dashboard" element={<DashboardLayout/>}>
      <Route index element={<LiveDashboardHome/>}/>
      <Route path="analytics" element={<AnalyticsPage/>}/>
      <Route path="products" element={<LiveProductsPage/>}/>
      <Route path="orders" element={<LiveOrdersPage/>}/>
      <Route path="finance" element={<LiveFinancePage/>}/>
      <Route path="finance/cash-flow" element={<LiveFinancePage mode="cashflow"/>}/>
      <Route path="finance/profit" element={<LiveProfitPage/>}/>
      <Route path="finance/expenses" element={<LiveFinancePage mode="expenses"/>}/>
      <Route path="finance/payouts" element={<LiveFinancePage mode="payouts"/>}/>
      {Object.entries(pageConfigs).filter(([route]) => ![
        "/dashboard/products", "/dashboard/orders", "/dashboard/finance",
        "/dashboard/finance/cash-flow", "/dashboard/finance/profit",
        "/dashboard/finance/expenses", "/dashboard/finance/payouts"
      ].includes(route)).map(([route, config]) => (
        <Route key={route} path={route.replace("/dashboard/", "")} element={<DataPage key={route} config={config}/>}/>
      ))}
      <Route path="chats" element={<ChatPage/>}/>
      <Route path="integrations" element={<IntegrationsPage/>}/>
      <Route path="ai" element={<AssistantPage/>}/>
      <Route path="settings" element={<SettingsPage/>}/>
      <Route path="support" element={<SupportPage/>}/>
      <Route path="*" element={<NotFoundPage/>}/>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
  </React.Suspense>;
}
