import React from "react";
import { Link } from "react-router-dom";

export function BrandLink({ appearance = "light" }) {
  return (
    <Link to="/" className="brand-lockup" aria-label="SavdoPilot bosh sahifasi">
      <img src={`/savdopilot-logo-${appearance}-winter.svg`} alt="" width="520" height="112"/>
    </Link>
  );
}

export function SidebarBrand({ collapsed }) {
  return (
    <div className="sidebar-brand">
      <img src="/favicon-winter.svg" alt={collapsed ? "SavdoPilot" : ""} width="36" height="36"/>
      {!collapsed && <span className="brand-word">Savdo<span>Pilot</span></span>}
    </div>
  );
}
