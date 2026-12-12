import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  Globe,
  Handshake,
  LogOut,
  Package,
  Radio,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { BrandLogo } from "./BrandLogo";

export function AppShell() {
  const { user, lang, setLang, t, switchRole, logout, activeHandover } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user) {
    return null;
  }

  const isFactory = user.role === "factory";

  const navItems = isFactory
    ? [
        { to: "/app/line-down", label: t.appNav.lineDown, icon: AlertTriangle, danger: true },
        { to: "/app/stock", label: t.appNav.stock, icon: Package },
        {
          to: "/app/handover",
          label: t.appNav.handover,
          icon: ShieldCheck,
          dot: Boolean(activeHandover),
        },
        { to: "/app/loans", label: t.appNav.loans, icon: Handshake },
      ]
    : [
        { to: "/app/requests", label: t.appNav.requests, icon: Radio, dot: true },
        { to: "/app/stock", label: t.appNav.stock, icon: Package },
        {
          to: "/app/handover",
          label: t.appNav.handover,
          icon: ShieldCheck,
          dot: Boolean(activeHandover),
        },
        { to: "/app/loans", label: t.appNav.loans, icon: Handshake },
      ];

  const handleRoleSwitch = () => {
    const nextIsFactory = user.role !== "factory";
    switchRole();
    navigate(nextIsFactory ? "/app/line-down" : "/app/requests");
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-dark)",
        position: "relative",
        overflowX: "hidden",
      }}
    >
      {/* Ambient Gradient Mesh */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          overflow: "hidden",
          pointerEvents: "none",
          zIndex: 0,
        }}
      >
        <div
          className="mesh-orb"
          style={{
            position: "absolute",
            top: "-18%",
            right: "-8%",
            width: "520px",
            height: "520px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, rgba(249,115,22,0.16) 0%, transparent 70%)",
            filter: "blur(90px)",
          }}
        />
        <div
          className="mesh-orb"
          style={{
            position: "absolute",
            bottom: "-18%",
            left: "-10%",
            width: "560px",
            height: "560px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, rgba(34,211,238,0.14) 0%, transparent 70%)",
            filter: "blur(100px)",
            animationDelay: "3s",
          }}
        />
      </div>

      {/* Top Bar */}
      <header
        className="glass-panel"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          borderTop: "none",
          borderLeft: "none",
          borderRight: "none",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          height: "68px",
          display: "flex",
          alignItems: "center",
        }}
      >
        <div
          className="container-max"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
            <div
              onClick={() => navigate("/")}
              style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
            >
              <BrandLogo size={36} />
              <div style={{ minWidth: 0 }}>
                <div
                  className="font-display"
                  style={{
                    fontSize: "1rem",
                    fontWeight: 700,
                    color: "#fff",
                    lineHeight: 1.1,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {user.unit.name}
                </div>
                <div
                  style={{
                    fontSize: "0.68rem",
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    fontWeight: 700,
                    color: isFactory ? "var(--brand-primary)" : "var(--brand-accent)",
                  }}
                >
                  {isFactory ? t.appNav.factoryRole : t.appNav.dealerRole}
                </div>
              </div>
            </div>
          </div>

          {/* Right Controls */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div
              className="hidden-mobile"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 12px",
                borderRadius: "9999px",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.1)",
                fontSize: "0.78rem",
                fontWeight: 600,
              }}
            >
              <Award size={14} color="#f97316" />
              <span>{user.unit.credits} cr</span>
              <span style={{ color: "rgba(255,255,255,0.25)" }}>|</span>
              <span style={{ color: "#10b981" }}>{user.unit.trustScore}/100</span>
            </div>

            <button
              type="button"
              onClick={handleRoleSwitch}
              className="btn-secondary"
              style={{ padding: "7px 12px", fontSize: "0.78rem", borderRadius: "10px" }}
              title="Switch between Factory and Dealer demo views"
            >
              <RefreshCw size={14} />
              <span className="hide-xs">{isFactory ? t.appNav.toDealerView : t.appNav.toFactoryView}</span>
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "hi" : "en")}
              className="btn-secondary"
              style={{ padding: "7px 10px", fontSize: "0.78rem", borderRadius: "10px" }}
            >
              <Globe size={14} />
              <span>{lang === "en" ? "HI" : "EN"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/login");
              }}
              className="btn-secondary"
              style={{ padding: "7px 10px", fontSize: "0.78rem", borderRadius: "10px" }}
              aria-label={t.appNav.logout}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content + Desktop Sidebar Layout */}
      <div
        className="container-max app-layout-grid"
        style={{
          flex: 1,
          display: "grid",
          gap: "24px",
          paddingTop: "24px",
          paddingBottom: "96px",
          position: "relative",
          zIndex: 10,
        }}
      >
        {/* Desktop Sidebar */}
        <aside className="desktop-sidebar">
          <div
            className="glass-panel"
            style={{
              borderRadius: "18px",
              padding: "14px",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              position: "sticky",
              top: "92px",
            }}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  style={({ isActive }) => ({
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "11px 14px",
                    borderRadius: "12px",
                    textDecoration: "none",
                    fontSize: "0.9rem",
                    fontWeight: 600,
                    color: isActive ? "#ffffff" : "rgba(248, 250, 252, 0.65)",
                    background: isActive
                      ? item.danger
                        ? "rgba(239, 68, 68, 0.16)"
                        : "rgba(34, 211, 238, 0.12)"
                      : "transparent",
                    border: isActive
                      ? item.danger
                        ? "1px solid rgba(239, 68, 68, 0.35)"
                        : "1px solid rgba(34, 211, 238, 0.32)"
                      : "1px solid transparent",
                    transition: "all 0.2s ease",
                  })}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <Icon size={18} strokeWidth={1.8} />
                    {item.label}
                  </span>
                  {item.dot && (
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "9999px",
                        background: item.danger ? "#ef4444" : "#22d3ee",
                        boxShadow: "0 0 8px currentColor",
                      }}
                    />
                  )}
                </NavLink>
              );
            })}
          </div>
        </aside>

        {/* Active View */}
        <main key={location.pathname} className="page-enter" style={{ minWidth: 0 }}>
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="mobile-bottom-nav glass-panel"
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 50,
          borderBottom: "none",
          borderLeft: "none",
          borderRight: "none",
          borderTop: "1px solid rgba(255,255,255,0.12)",
          padding: "8px 12px calc(8px + env(safe-area-inset-bottom))",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${navItems.length}, 1fr)`,
            gap: "4px",
          }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                style={({ isActive }) => ({
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "4px",
                  padding: "6px 4px",
                  borderRadius: "10px",
                  textDecoration: "none",
                  fontSize: "0.7rem",
                  fontWeight: 600,
                  color: isActive
                    ? item.danger
                      ? "#f87171"
                      : "var(--brand-accent)"
                    : "rgba(248, 250, 252, 0.58)",
                  background: isActive ? "rgba(255,255,255,0.06)" : "transparent",
                })}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <style>{`
        .app-layout-grid {
          grid-template-columns: 1fr;
        }
        .desktop-sidebar {
          display: none;
        }
        .mobile-bottom-nav {
          display: block;
        }
        .hidden-mobile {
          display: none !important;
        }
        @media (max-width: 480px) {
          .hide-xs { display: none; }
        }
        @media (min-width: 768px) {
          .app-layout-grid {
            grid-template-columns: 230px 1fr;
            padding-bottom: 40px !important;
          }
          .desktop-sidebar {
            display: block;
          }
          .mobile-bottom-nav {
            display: none;
          }
          .hidden-mobile {
            display: flex !important;
          }
        }
      `}</style>
    </div>
  );
}
