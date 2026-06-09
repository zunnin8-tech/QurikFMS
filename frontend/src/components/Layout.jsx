import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LayoutDashboard, Boxes, Layers, Scissors, Package, Users, Wallet,
  Tag, Settings, LogOut, Menu, X, ShieldCheck, Receipt, Truck, Sparkles,
} from "lucide-react";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/lots", label: "Production Lots", icon: Layers },
  { to: "/cutting", label: "Cutting", icon: Scissors },
  { to: "/stitching", label: "Stitching", icon: Sparkles },
  { to: "/fabric", label: "Fabric Inventory", icon: Boxes },
  { to: "/accessories", label: "Accessories", icon: Package },
  { to: "/workers", label: "Workers", icon: Users },
  { to: "/payroll", label: "Payroll & Ledger", icon: Wallet },
  { to: "/piece-rates", label: "Piece Rates", icon: Tag },
  { to: "/dispatch", label: "Dispatch", icon: Truck },
  { to: "/expenses", label: "Expenses", icon: Receipt },
  { to: "/master-data", label: "Master Data", icon: Settings },
  { to: "/users", label: "Users & Roles", icon: ShieldCheck, adminOnly: true },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const items = NAV.filter((n) => !n.adminOnly || user?.role === "Admin");

  const SidebarInner = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-6 flex items-center gap-3 border-b border-white/5">
        <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
          <Scissors className="h-5 w-5 text-white" />
        </div>
        <div>
          <p className="font-display text-lg font-extrabold text-white leading-none">Quirk Apparel</p>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-indigo-400 mt-1">Factory ERP</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            data-testid={`nav-${to.replace("/", "")}`}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                isActive
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`
            }
          >
            <Icon className="h-[18px] w-[18px]" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="p-3 border-t border-white/5">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg">
          {user?.picture ? (
            <img src={user.picture} alt="" className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="h-9 w-9 rounded-full bg-indigo-500 flex items-center justify-center text-white font-bold text-sm">
              {user?.name?.[0]?.toUpperCase() || "U"}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-white truncate">{user?.name}</p>
            <p className="text-[11px] font-semibold text-indigo-400 truncate">{user?.role}</p>
          </div>
          <button
            data-testid="logout-button"
            onClick={() => { logout(); navigate("/"); }}
            className="text-slate-400 hover:text-rose-400 transition-colors p-1.5"
            title="Logout"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 flex-shrink-0 bg-[#0A0A0A] sticky top-0 h-screen">{SidebarInner}</aside>

      {/* Mobile sidebar */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="relative w-64 bg-[#0A0A0A] h-full">{SidebarInner}</aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <button data-testid="mobile-menu-button" onClick={() => setOpen(true)} className="p-1">
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
          <p className="font-display font-extrabold text-slate-900">Quirk Apparel</p>
          <div className="w-8" />
        </header>
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
