import React, { useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import {
  Activity, Archive, BarChart3, Bell, Boxes, CalendarClock, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, ClipboardList, CreditCard, FileBarChart,
  FileText, Home, Layers, LogOut, Megaphone, Menu, MessageCircle, MessageSquare,
  Package, PlugZap, Settings, ShieldCheck, ShoppingCart, Sparkles, Store,
  Sun, Moon, Wallet, X, Users
} from "lucide-react";
import { pageConfigs } from "./data";
import { UIContext } from "./context";
const LandingPage = React.lazy(() => import("./pages").then((module) => ({ default: module.LandingPage })));
const DataPage = React.lazy(() => import("./pages").then((module) => ({ default: module.DataPage })));
const ChatPage = React.lazy(() => import("./pages").then((module) => ({ default: module.ChatPage })));
const IntegrationsPage = React.lazy(() => import("./pages").then((module) => ({ default: module.IntegrationsPage })));
const AIPage = React.lazy(() => import("./pages").then((module) => ({ default: module.AIPage })));
const SettingsPage = React.lazy(() => import("./pages").then((module) => ({ default: module.SettingsPage })));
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

function Sidebar({ collapsed, mobileOpen, onToggle, onClose }) {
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
    <aside className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <div className="brand-row">
        <div className="brand-mark"><Activity size={20} /></div>
        {!collapsed && <div className="brand-word">SELLWAY<span>PRO</span></div>}
        <button className="icon-button sidebar-collapse" onClick={onToggle} title={collapsed ? "Menyuni ochish" : "Menyuni yig‘ish"}>
          {collapsed ? <ChevronRight size={17}/> : <ChevronLeft size={17}/>}
        </button>
        <button className="icon-button mobile-close" onClick={onClose}><X size={18}/></button>
      </div>
      {!collapsed && <div className="workspace-switch"><div className="workspace-icon"><Store size={16}/></div><div><strong>Demo do‘kon</strong><small>Uzum Market</small></div><ChevronDown size={15}/></div>}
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
        <div className="plan-card"><div className="plan-icon"><ShieldCheck size={17}/></div><div><strong>Sinov rejimi</strong><small>7 kun bepul</small></div><span className="plan-dot"/></div>
        <div className="sidebar-user"><div className="avatar">SD</div><div><strong>Sellway demo</strong><small>Do‘kon egasi</small></div><button className="icon-button"><LogOut size={16}/></button></div>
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

function Topbar({ onMenu, dark, onTheme }) {
  const location = useLocation();
  const { period, setPeriod, notify } = React.useContext(UIContext);
  const [periodOpen, setPeriodOpen] = useState(false);
  const periods = ["7 kun", "30 kun", "90 kun"];
  const title = titleMap[location.pathname] || "Sellway";
  return <header className="topbar">
    <div className="topbar-left">
      <button className="icon-button mobile-menu" onClick={onMenu}><Menu size={20}/></button>
      <div className="breadcrumb"><span>Boshqaruv</span><span className="crumb-sep">/</span><strong>{title}</strong></div>
    </div>
    <div className="topbar-actions">
      <div className="period-wrap">
        <button className="period-button" onClick={() => setPeriodOpen(!periodOpen)}><CalendarClock size={16}/><span>{period}</span><ChevronDown size={14}/></button>
        {periodOpen && <div className="period-menu">{periods.map((p) => <button key={p} className={period===p?"selected":""} onClick={() => {setPeriod(p);setPeriodOpen(false);notify(p+" davri tanlandi");}}>{p}</button>)}</div>}
      </div>
      <button className="icon-button top-search" onClick={() => notify("Qidiruv paneli tez orada qo‘shiladi")} title="Qidirish"><span className="search-glyph">⌕</span></button>
      <button className="icon-button" onClick={onTheme} title="Mavzuni almashtirish">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
      <button className="icon-button notification-button" onClick={() => notify("Hozircha yangi bildirishnoma yo‘q")} title="Bildirishnomalar"><Bell size={18}/><i/></button>
      <div className="topbar-user"><div className="avatar">SD</div><div><strong>Sellway demo</strong><small>Egasi</small></div><ChevronDown size={14}/></div>
    </div>
  </header>;
}

function DashboardLayout() {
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
  return <UIContext.Provider value={{ period, setPeriod, notify, dark }}>
    <div className={`dashboard-shell ${dark ? "dark-mode" : ""}`}>
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onToggle={() => setCollapsed(!collapsed)} onClose={() => setMobileOpen(false)}/>
      <div className="dashboard-main">
        <Topbar onMenu={() => setMobileOpen(true)} dark={dark} onTheme={() => setDark(!dark)}/>
        <main className="page-content"><Outlet/></main>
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
        <Route key={route} path={route.replace("/dashboard/", "")} element={<DataPage config={config}/>}/>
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
