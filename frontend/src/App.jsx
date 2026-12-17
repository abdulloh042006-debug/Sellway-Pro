import React, { useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  Activity, Archive, BarChart3, Bell, Boxes, CalendarClock, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, ClipboardList, CreditCard, FileBarChart,
  FileText, Home, Layers, LogOut, Megaphone, Menu, MessageCircle, MessageSquare,
  Package, PlugZap, Settings, ShieldCheck, ShoppingCart, Sparkles, Store,
  Sun, Moon, Wallet, X, Users
} from "lucide-react";
import { pageConfigs } from "./data";
import { UIContext } from "./context";
import { authApi } from "./auth-api";
import { SidebarBrand } from "./brand";
const LandingPage = React.lazy(() => import("./pages").then((module) => ({ default: module.LandingPage })));
const DataPage = React.lazy(() => import("./pages").then((module) => ({ default: module.DataPage })));
const ChatPage = React.lazy(() => import("./pages").then((module) => ({ default: module.ChatPage })));
const IntegrationsPage = React.lazy(() => import("./pages").then((module) => ({ default: module.IntegrationsPage })));
const AIPage = React.lazy(() => import("./pages").then((module) => ({ default: module.AIPage })));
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
  { to: "/dashboard/ai", label: "AI yordamchi", icon: Sparkles },
  { to: "/dashboard/settings", label: "Sozlamalar", icon: Settings },
  { to: "/dashboard/support", label: "Yordam markazi", icon: CircleHelp }
];

function Sidebar({ collapsed, mobileOpen, onToggle, onClose, onLogout, accountInfo }) {
  const location = useLocation();
  const initialGroups = navGroups.filter((g) => g.children.some((c) => location.pathname.startsWith(c.to))).map((g) => g.id);
  const [openGroups, setOpenGroups] = useState(["finance", "customers", "marketing", ...initialGroups]);
  const toggleGroup = (id) => setOpenGroups((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const linkClass = ({ isActive }) => "nav-link" + (isActive ? " active" : "");
  const renderLink = (item) => {
    const Icon = item.icon;
    return <NavLink key={item.to} to={item.to} end={item.end} className={linkClass} onClick={onClose} title={collapsed ? item.label : undefined}>
      <Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>
    </NavLink>;
  };

  return <>
    {mobileOpen && <button className="mobile-backdrop" onClick={onClose} aria-label="Menyuni yopish" />}
    <aside id="dashboard-sidebar" className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <div className="brand-row">
        <SidebarBrand collapsed={collapsed}/>
        <button className="icon-button sidebar-collapse" onClick={onToggle} title={collapsed ? "Menyuni ochish" : "Menyuni yig‘ish"}>
          {collapsed ? <ChevronRight size={17}/> : <ChevronLeft size={17}/>}
        </button>
        <button type="button" className="icon-button mobile-close" onClick={onClose} aria-label="Asosiy menyuni yopish"><X size={18}/></button>
      </div>
      {!collapsed && <div className="workspace-switch"><div className="workspace-icon"><Store size={16}/></div><div><strong>{accountInfo.workspaceName}</strong><small>{accountInfo.isDemo ? "Demo rejim" : "Faol ish maydoni"}</small></div></div>}
      <div className="sidebar-scroll">
        {!collapsed && <div className="nav-caption">ISH MAYDONI</div>}
        <nav className="nav-list">
          {navItems.map(renderLink)}
          {navGroups.map((group) => {
            const Icon = group.icon;
            const expanded = openGroups.includes(group.id);
            const active = group.children.some((child) => location.pathname === child.to || location.pathname.startsWith(child.to + "/"));
            return <div className="nav-group" key={group.id}>
              <button className={`nav-group-button ${active ? "group-active" : ""}`} onClick={() => toggleGroup(group.id)} title={collapsed ? group.label : undefined}>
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
        <div className="plan-card"><div className="plan-icon"><ShieldCheck size={17}/></div><div><strong>{accountInfo.isDemo ? "Demo rejim" : "Hisob holati"}</strong><small>{accountInfo.isDemo ? "Haqiqiy tarif belgilanmagan" : "Tarifni sozlamalarda ko‘ring"}</small></div><span className="plan-dot"/></div>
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
  "/dashboard/ai": "AI yordamchi",
  "/dashboard/settings": "Sozlamalar",
  "/dashboard/support": "Yordam markazi",
  "/dashboard/business/compare": "Do‘konlar taqqoslanishi",
  "/dashboard/business/control": "Operatsion nazorat"
};

function Topbar({ onMenu, mobileOpen, dark, onTheme, accountInfo }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { period, setPeriod, notify } = React.useContext(UIContext);
  const [periodOpen, setPeriodOpen] = useState(false);
  const periods = ["7 kun", "30 kun", "90 kun"];
  const title = titleMap[location.pathname] || "SavdoPilot";
  return <header className="topbar">
    <div className="topbar-left">
      <button type="button" className="icon-button mobile-menu" onClick={onMenu} aria-label="Asosiy menyuni ochish" aria-expanded={mobileOpen} aria-controls="dashboard-sidebar"><Menu size={20}/></button>
      <div className="breadcrumb"><span>Boshqaruv</span><span className="crumb-sep">/</span><strong>{title}</strong></div>
    </div>
    <div className="topbar-actions">
      <button className="primary-button" onClick={() => {
        if (location.pathname === "/dashboard/integrations") {
          window.dispatchEvent(new CustomEvent("sellway:open-uzum-connect"));
        } else {
          navigate("/dashboard/integrations", { state: { openUzumGuide: true } });
        }
      }}><PlugZap size={16}/>Do‘konni ulash</button>
      <div className="period-wrap">
        <button className="period-button" onClick={() => setPeriodOpen(!periodOpen)}><CalendarClock size={16}/><span>{period}</span><ChevronDown size={14}/></button>
        {periodOpen && <div className="period-menu">{periods.map((p) => <button key={p} className={period===p?"selected":""} onClick={() => {setPeriod(p);setPeriodOpen(false);notify(p+" davri tanlandi");}}>{p}</button>)}</div>}
      </div>
      <button className="icon-button top-search" onClick={() => notify("Qidiruv paneli tez orada qo‘shiladi")} title="Qidirish"><span className="search-glyph">⌕</span></button>
      <button className="icon-button" onClick={onTheme} title="Mavzuni almashtirish">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
      <button className="icon-button notification-button" onClick={() => notify("Hozircha yangi bildirishnoma yo‘q")} title="Bildirishnomalar"><Bell size={18}/><i/></button>
      <div className="topbar-user"><div className="avatar">{accountInfo.initials}</div><div><strong>{accountInfo.userName}</strong><small>{accountInfo.isDemo ? "Demo rejim" : "SavdoPilot hisob"}</small></div></div>
    </div>
  </header>;
}

function readAccountInfo() {
  let user = {};
  try { user = JSON.parse(sessionStorage.getItem("sellway_user") || "{}"); } catch { user = {}; }
  const userName = user.name || "Demo foydalanuvchi";
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "SD";
  return {
    userName,
    initials,
    workspaceId: sessionStorage.getItem("sellway_workspace_id"),
    workspaceName: sessionStorage.getItem("sellway_workspace_name") || "Demo do‘kon",
    isDemo: !sessionStorage.getItem("sellway_access_token")
  };
}

function DashboardLayout() {
  const { pathname } = useLocation();
  const sample = Boolean(pageConfigs[pathname]) && !/^\/dashboard\/(products|orders|finance(\/(cash-flow|profit|expenses|payouts))?)$/.test(pathname)
    || ["/dashboard/support", "/dashboard/chats"].includes(pathname);
  const navigate = useNavigate();
  const [accountInfo, setAccountInfo] = useState(readAccountInfo);
  const [period, setPeriod] = useState("30 kun");
  const [toast, setToast] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);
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
  return <UIContext.Provider value={{ period, setPeriod, notify, dark }}>
    <div className={`dashboard-shell ${dark ? "dark-mode" : ""}`}>
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onToggle={() => setCollapsed(!collapsed)} onClose={() => setMobileOpen(false)} onLogout={logout} accountInfo={accountInfo}/>
      <div className="dashboard-main">
        <Topbar mobileOpen={mobileOpen} onMenu={() => setMobileOpen(true)} dark={dark} onTheme={() => setDark(!dark)} accountInfo={accountInfo}/>
        <main className="page-content">{(sample || accountInfo.isDemo) && <aside className="sample-banner">Demo rejimi · Namunaviy ma’lumotlar. O‘zgarishlar serverga saqlanmaydi.</aside>}
          <Outlet key={accountInfo.workspaceId}/></main>
      </div>
      {toast && <div className="toast"><span className="toast-check">✓</span>{toast}</div>}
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
      <Route path="ai" element={<AIPage/>}/>
      <Route path="settings" element={<SettingsPage/>}/>
      <Route path="support" element={<SupportPage/>}/>
      <Route path="*" element={<NotFoundPage/>}/>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
  </React.Suspense>;
}
