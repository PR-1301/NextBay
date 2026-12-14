import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ExternalLink,
  Globe,
  Handshake,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { CLUSTERS } from "../lib/geo";
import { BrandLogo } from "./BrandLogo";
import { CityProvider } from "./city/CityProvider";
import { useClusterData } from "./dashboard/useClusterData";

const ACCESSIBLE_CLUSTERS = [CLUSTERS["midc-nagpur"], CLUSTERS["midc-bhosari"]];

function useDismiss(open, setOpen) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);
  return ref;
}

function ClusterSelector() {
  const { clusterId, homeClusterId, allowedClusters, setClusterId } = useApp();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const ref = useDismiss(open, setOpen);

  const activeCluster = CLUSTERS[clusterId] || CLUSTERS["midc-nagpur"];
  const isHome = clusterId === homeClusterId;

  const handleSelect = (targetId) => {
    const allowed = allowedClusters.includes(targetId);
    if (!allowed) {
      setNotice(
        `Access restricted: your account is registered to ${CLUSTERS[homeClusterId]?.name || homeClusterId}. Multi-cluster permissions are not yet granted by the backend.`
      );
      return;
    }
    setNotice("");
    setClusterId(targetId);
    setOpen(false);
  };

  return (
    <div className="menu-anchor" ref={ref}>
      <button
        type="button"
        className="cluster-pill"
        aria-expanded={open}
        aria-label="Active industrial cluster"
        onClick={() => {
          setNotice("");
          setOpen((v) => !v);
        }}
      >
        <MapPin size={14} className="cluster-pill__pin" />
        <span className="cluster-pill__text">
          <strong>{activeCluster.shortName}</strong>
          <small>{activeCluster.city}</small>
        </span>
        {isHome && (
          <span className="cluster-pill__badge" title="Registered home cluster">
            <Home size={11} />
            Home
          </span>
        )}
        <ChevronDown size={14} className="cluster-pill__chev" />
      </button>

      {open && (
        <div className="menu menu--wide cluster-menu" role="menu">
          <div className="menu__title">Industrial Clusters</div>
          <div className="cluster-menu__list">
            {ACCESSIBLE_CLUSTERS.map((c) => {
              const isSelected = c.id === clusterId;
              const isHomeCluster = c.id === homeClusterId;
              const isAllowed = allowedClusters.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  role="menuitem"
                  className={`cluster-menu__item ${isSelected ? "is-active" : ""} ${!isAllowed ? "is-locked" : ""}`}
                  onClick={() => handleSelect(c.id)}
                >
                  <div className="cluster-menu__info">
                    <div className="cluster-menu__name">
                      <span>{c.name}</span>
                      {isHomeCluster && (
                        <span className="cluster-tag cluster-tag--home">
                          <Home size={10} /> Home
                        </span>
                      )}
                      {isSelected && (
                        <span className="cluster-tag cluster-tag--active">Active</span>
                      )}
                    </div>
                    <small className="cluster-menu__city">
                      {c.city} · {c.authority}
                    </small>
                  </div>
                  <div className="cluster-menu__state">
                    {!isAllowed ? (
                      <span className="cluster-lock" title="Restricted to authorized accounts">
                        <Lock size={13} /> Restricted
                      </span>
                    ) : isSelected ? (
                      <Check size={15} className="cluster-check" />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
          {notice && (
            <p className="cluster-menu__notice" role="status">
              <Lock size={13} />
              <span>{notice}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationsMenu() {
  const { t } = useApp();
  const navigate = useNavigate();
  const { alerts } = useClusterData();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, setOpen);
  const d = t.dash;
  return (
    <div className="menu-anchor" ref={ref}>
      <button
        type="button"
        className="nav-icon-btn"
        aria-label={`${d.nav.notifications} (${alerts.length})`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={17} />
        {alerts.length > 0 && <span className="nav-icon-btn__badge">{alerts.length}</span>}
      </button>
      {open && (
        <div className="menu menu--wide" role="menu">
          <div className="menu__title">{d.nav.notifications}</div>
          {alerts.length === 0 && <p className="menu__empty">{d.nav.noNotifications}</p>}
          {alerts.map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              className={`menu__alert tone-${a.tone}`}
              onClick={() => {
                setOpen(false);
                if (a.to) navigate(a.to);
              }}
            >
              <span className="menu__alert-bar" />
              <span>
                <b>{a.title}</b>
                <small>{a.meta}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TelegramConnectMenu() {
  const { user, authMode, telegramInfo, refreshTelegramLink } = useApp();
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const ref = useDismiss(open, setOpen);

  const handleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next && authMode === "live") {
      refreshTelegramLink();
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    await refreshTelegramLink();
    setChecking(false);
  };

  const connected = Boolean(telegramInfo?.connected);

  return (
    <div className="menu-anchor" ref={ref}>
      <button
        type="button"
        className="nav-icon-btn"
        aria-label="Connect Telegram Bot"
        aria-expanded={open}
        title={connected ? "Telegram connected" : "Connect Telegram"}
        onClick={handleOpen}
      >
        <MessageCircle size={17} color={connected ? "#51BD83" : undefined} />
        {connected && (
          <span
            className="nav-icon-btn__badge"
            style={{ background: "#51BD83", width: "8px", height: "8px", minWidth: "8px", padding: 0 }}
          />
        )}
      </button>
      {open && (
        <div className="menu menu--wide" role="menu">
          <div className="menu__title">
            Telegram Alerts {connected ? "· Connected" : "· Not linked"}
          </div>
          {authMode !== "live" ? (
            <p className="menu__empty">
              Sign in with the live server running to link <code>{user?.unit?.id}</code> with Telegram.
            </p>
          ) : (
            <div style={{ padding: "8px 12px 12px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <p style={{ margin: 0, fontSize: "0.8rem", opacity: 0.85, lineHeight: 1.4 }}>
                Receive urgent Line Down wave alerts, 4-digit pickup codes, and loan reminders in Telegram.
              </p>
              {telegramInfo?.deepLink ? (
                <a
                  href={telegramInfo.deepLink}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-pill btn-pill--primary btn-pill--sm"
                  style={{ justifyContent: "center", textDecoration: "none" }}
                >
                  <ExternalLink size={14} />
                  <span>{connected ? "Open @" + telegramInfo.botUsername : "Connect Telegram Bot"}</span>
                </a>
              ) : (
                <div style={{ fontSize: "0.78rem", opacity: 0.85 }}>
                  Open your bot in Telegram and send <code>/link {user?.unit?.id}</code>.
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                <small style={{ opacity: 0.7 }}>
                  Unit ID: <code>{user?.unit?.id}</code>
                </small>
                <button
                  type="button"
                  className="link-btn"
                  onClick={handleRefresh}
                  disabled={checking}
                  style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.78rem" }}
                >
                  {connected ? <Check size={13} /> : <RefreshCw size={13} />}
                  <span>{checking ? "Checking..." : "Refresh status"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ onSwitchRole }) {
  const { t, user, lang, setLang, logout, authMode, telegramInfo, refreshTelegramLink } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, setOpen);
  const d = t.dash;
  const isFactory = user.role === "factory";
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="avatar-btn" aria-label={d.nav.profile} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className={`avatar avatar--${user.role}`}>{initials}</span>
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu__profile">
            <span className={`avatar avatar--lg avatar--${user.role}`}>{initials}</span>
            <div>
              <b>{user.name}</b>
              <small>{user.unit.name}</small>
              <span className="menu__role">
                {isFactory ? t.appNav.factoryRole : t.appNav.dealerRole} · {authMode === "live" ? "Live DB" : "Demo"}
              </span>
            </div>
          </div>
          <div className="menu__stats">
            <span>
              <b>{user.unit.credits}</b> {d.nav.credits}
            </span>
            <span>
              {d.nav.trust} <b>{user.unit.trustScore}</b>/100
            </span>
          </div>
          {telegramInfo?.deepLink ? (
            <a
              role="menuitem"
              href={telegramInfo.deepLink}
              target="_blank"
              rel="noreferrer"
              className="menu__item"
              onClick={() => {
                setOpen(false);
                setTimeout(() => refreshTelegramLink(), 2500);
              }}
              style={{ textDecoration: "none" }}
            >
              <MessageCircle size={15} color={telegramInfo.connected ? "#51BD83" : undefined} />{" "}
              {telegramInfo.connected ? "Telegram Connected" : "Connect Telegram"}
            </a>
          ) : null}
          <button
            type="button"
            role="menuitem"
            className="menu__item"
            onClick={() => {
              setOpen(false);
              onSwitchRole();
            }}
          >
            <RefreshCw size={15} /> {isFactory ? t.appNav.toDealerView : t.appNav.toFactoryView}
          </button>
          <button type="button" role="menuitem" className="menu__item" onClick={() => setLang(lang === "en" ? "hi" : "en")}>
            <Globe size={15} /> {d.nav.language}: {lang === "en" ? "English → हिंदी" : "हिंदी → English"}
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu__item"
            onClick={() => {
              setOpen(false);
              navigate("/app/monitor");
            }}
          >
            <Activity size={15} /> {d.nav.monitor}
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu__item menu__item--danger"
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
          >
            <LogOut size={15} /> {t.appNav.logout}
          </button>
        </div>
      )}
    </div>
  );
}

function ThemeSwitch() {
  const { theme, toggleTheme, t } = useApp();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className={`theme-switch ${dark ? "is-dark" : ""}`}
      role="switch"
      aria-checked={dark}
      aria-label={dark ? t.dash.nav.themeLight : t.dash.nav.themeDark}
      title={dark ? t.dash.nav.themeLight : t.dash.nav.themeDark}
      onClick={toggleTheme}
    >
      <span className="theme-switch__knob">{dark ? <Moon size={13} /> : <Sun size={13} />}</span>
    </button>
  );
}

function ShellInner() {
  const { user, lang, setLang, t, switchRole, activeHandover, authMode, logout } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const d = t.dash;
  const isFactory = user.role === "factory";

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const variant = location.pathname.startsWith("/app/overview")
    ? "overview"
    : location.pathname.startsWith("/app/monitor")
      ? "monitor"
      : "console";

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setMobileOpen(false);
  }, [location.pathname]);

  const navItems = [
    { to: "/app/overview", label: d.nav.overview, icon: LayoutDashboard },
    isFactory
      ? { to: "/app/line-down", label: t.appNav.lineDown, icon: AlertTriangle, danger: true }
      : { to: "/app/requests", label: t.appNav.requests, icon: Radio, dot: true },
    { to: "/app/stock", label: t.appNav.stock, icon: Package },
    { to: "/app/handover", label: t.appNav.handover, icon: ShieldCheck, dot: Boolean(activeHandover) },
    { to: "/app/loans", label: t.appNav.loans, icon: Handshake },
    { to: "/app/monitor", label: d.nav.monitor, icon: Activity },
  ];

  const handleRoleSwitch = () => {
    switchRole();
    navigate("/app/overview");
  };

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

  return (
    <div className={`shell shell--${variant} ${collapsed ? "is-sidebar-collapsed" : ""}`}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Persistent dark charcoal left sidebar */}
      <aside className={`sidebar ${mobileOpen ? "is-open" : ""}`} aria-label="Primary navigation">
        <div className="sidebar__head">
          <button
            type="button"
            className="sidebar__brand"
            onClick={() => navigate("/app/overview")}
            aria-label="SpareLink — overview"
          >
            <BrandLogo size={32} />
            {!collapsed && (
              <span className="sidebar__wordmark">
                <strong>SpareLink</strong>
                <small>Industrial Exchange</small>
              </span>
            )}
          </button>
          <button
            type="button"
            className="sidebar__collapse-btn hide-mobile"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
          <button
            type="button"
            className="sidebar__close-btn show-mobile"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar__nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `sidebar__link ${isActive ? "is-active" : ""} ${item.danger ? "is-danger" : ""}`
                }
              >
                <Icon size={18} strokeWidth={1.9} />
                {!collapsed && <span className="sidebar__link-label">{item.label}</span>}
                {item.dot && <span className="sidebar__dot" />}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar__account">
            <span className={`avatar avatar--${user.role}`}>{initials}</span>
            {!collapsed && (
              <div className="sidebar__account-info">
                <strong>{user.unit.name}</strong>
                <small>
                  {user.name} · {authMode === "live" ? "Live" : "Demo"}
                </small>
              </div>
            )}
          </div>
          {!collapsed && (
            <div className="sidebar__footer-actions">
              <button
                type="button"
                className="sidebar__mini-btn"
                onClick={handleRoleSwitch}
                title={isFactory ? t.appNav.toDealerView : t.appNav.toFactoryView}
              >
                <RefreshCw size={13} />
                <span>{isFactory ? "Dealer View" : "Factory View"}</span>
              </button>
              <button
                type="button"
                className="sidebar__mini-btn sidebar__mini-btn--danger"
                onClick={async () => {
                  await logout();
                  navigate("/login");
                }}
                title={t.appNav.logout}
                aria-label={t.appNav.logout}
              >
                <LogOut size={13} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="shell__workspace">
        <header className="topbar" role="banner">
          <div className="topbar__left">
            <button
              type="button"
              className="nav-icon-btn show-mobile"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <ClusterSelector />
          </div>

          <div className="topbar__actions">
            <TelegramConnectMenu />
            <NotificationsMenu />
            <button
              type="button"
              className="nav-icon-btn"
              onClick={() => setLang(lang === "en" ? "hi" : "en")}
              aria-label={d.nav.language}
              title={d.nav.language}
            >
              <span className="nav-icon-btn__text">{lang === "en" ? "हि" : "EN"}</span>
            </button>
            <ThemeSwitch />
            <ProfileMenu onSwitchRole={handleRoleSwitch} />
          </div>
        </header>

        <main id="main" key={location.pathname} className={`shell__main page-enter shell__main--${variant}`}>
          {variant === "console" ? (
            <div className="console">
              <Outlet />
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  );
}

export function AppShell() {
  const { user } = useApp();
  if (!user) return null;
  return (
    <CityProvider>
      <ShellInner />
    </CityProvider>
  );
}
