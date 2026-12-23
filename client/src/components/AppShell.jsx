import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  ExternalLink,
  Handshake,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { useSiteTheme } from "../site/useSiteTheme";
import { useReveal } from "../hooks/useReveal";
import { LangSelect } from "./LangSelect";
import { BrandLogo } from "./BrandLogo";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { ConnectionBanner } from "./ConnectionBanner";
import { ErrorBoundary } from "./ErrorBoundary";
import { SectionLoader } from "./SectionLoader";
import { CityProvider } from "./city/CityProvider";
import { useClusterData } from "./dashboard/useClusterData";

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
  const { user, authMode, telegramInfo, refreshTelegramLink, setTelegramLanguage, t } = useApp();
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
        aria-label={t.flow.tgConnectBot}
        aria-expanded={open}
        title={connected ? t.flow.tgConnected : t.flow.tgConnect}
        onClick={handleOpen}
      >
        <MessageCircle size={17} color={connected ? "#51BD83" : undefined} />
        {!connected && <span className="nav-icon-btn__badge" style={{ background: "#F28C28" }}>!</span>}
      </button>
      {open && (
        <div className="menu menu--wide" role="menu">
          <div className="menu__title">
            {t.flow.tgTitle} · {connected ? t.flow.tgLinked : t.flow.tgNotLinked}
          </div>
          {authMode !== "live" ? (
            <p className="menu__empty">
              {t.flow.tgNeedServer} <code>{user?.unit?.id}</code>
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "4px 2px" }}>
              <p style={{ margin: 0, fontSize: "0.8rem", opacity: 0.85, lineHeight: 1.4 }}>
                {t.flow.tgAbout}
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
                  <span>{connected ? t.flow.tgOpen.replace("{bot}", telegramInfo.botUsername) : t.flow.tgConnectBot}</span>
                </a>
              ) : (
                <div style={{ fontSize: "0.78rem", opacity: 0.85 }}>
                  {telegramInfo?.demo ? (
                    t.up.demoTelegram
                  ) : telegramInfo?.linkCommand ? (
                    <>
                      {t.flow.sendToBot} <code style={{ wordBreak: "break-all" }}>{telegramInfo.linkCommand}</code>
                    </>
                  ) : (
                    t.flow.botOff
                  )}
                </div>
              )}
              {(telegramInfo?.deepLink || telegramInfo?.linkCommand) && (
                <small style={{ opacity: 0.7 }}>{t.flow.connectHint}</small>
              )}
              <label className="tg-lang">
                {t.up.telegramLanguage}
                <select value={telegramInfo?.language || "en"} onChange={(e) => setTelegramLanguage(e.target.value).catch(() => {})}>
                  <option value="en">English</option>
                  <option value="hi">हिन्दी</option>
                  <option value="mr">मराठी</option>
                </select>
              </label>
              <button
                type="button"
                className="menu__item"
                onClick={handleRefresh}
                disabled={checking}
              >
                <RefreshCw size={14} className={checking ? "spin-precision" : ""} />
                <span>{checking ? t.flow.tgChecking : t.flow.tgRefresh}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ onSwitchRole }) {
  const { t, user, logout, authMode, telegramInfo, refreshTelegramLink } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const closePassword = useCallback(() => setChangingPassword(false), []);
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
          {user.isDemo && (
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
          )}
          <LangSelect className="lang-select--menu" />
          {authMode === "live" && !user.isDemo && (
            <button
              type="button"
              role="menuitem"
              className="menu__item"
              onClick={() => {
                setOpen(false);
                setChangingPassword(true);
              }}
            >
              <KeyRound size={15} /> {t.flow.changePassword}
            </button>
          )}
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
              {telegramInfo.connected ? t.flow.tgConnected : t.flow.tgConnect}
            </a>
          ) : null}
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
            className="menu__item"
            onClick={() => {
              setOpen(false);
              navigate("/app/risk");
            }}
          >
            <ShieldAlert size={15} /> {t.up.risk.nav}
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu__item menu__item--danger"
            onClick={() => {
              logout();
              navigate("/login");
            }}
          >
            <LogOut size={15} /> {t.appNav.logout}
          </button>
        </div>
      )}
      {changingPassword && <ChangePasswordDialog onClose={closePassword} />}
    </div>
  );
}

function ThemeSwitch() {
  const { t } = useApp();
  const [theme, toggleTheme] = useSiteTheme();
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

const DESKTOP_QUERY = "(min-width: 768px)";

function useIsDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(DESKTOP_QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches
  );
}

function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem("nextbay-sidebar");
      if (saved) return saved === "collapsed";
    } catch {
      /* storage unavailable */
    }
    return window.innerWidth < 1200;
  });
  const toggle = () =>
    setCollapsed((v) => {
      try {
        localStorage.setItem("nextbay-sidebar", v ? "open" : "collapsed");
      } catch {
        /* storage unavailable */
      }
      return !v;
    });
  return [collapsed, toggle];
}

function Sidebar({ navItems, collapsed, onToggle, onSwitchRole }) {
  const { user, t, logout } = useApp();
  const navigate = useNavigate();
  const { alerts } = useClusterData();
  const isFactory = user.role === "factory";
  const items = [...navItems.filter((i) => !i.mobileOnly)];
  items.splice(1, 0, { to: "/app/notifications", label: t.dash.nav.notifications, icon: Bell, count: alerts.length });
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside className="sidebar">
      <div className="sidebar__head">
        <button type="button" className="sidebar__brand" onClick={() => navigate("/app/overview")} aria-label="NextBay — overview">
          <BrandLogo size={38} />
          <span className="sidebar__wordmark">
            NextBay
            <small title={user.unit.name}>{user.unit.name}</small>
          </span>
        </button>
        <button
          type="button"
          className="sidebar__toggle"
          onClick={onToggle}
          aria-label={collapsed ? t.flow.expandSidebar : t.flow.collapseSidebar}
          aria-expanded={!collapsed}
        >
          <ToggleIcon size={17} />
        </button>
      </div>

      {isFactory && (
        <button type="button" className="sidebar__cta" onClick={() => navigate("/app/line-down")} title={t.appNav.lineDown}>
          <AlertTriangle size={18} />
          <span className="sidebar__label">{t.appNav.lineDown}</span>
        </button>
      )}

      <nav className="sidebar__nav" aria-label="Primary">
        {items.map((item, index) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `sidebar__link ${isActive ? "is-active" : ""}`}
                style={{ "--i": index }}
                title={collapsed ? item.label : undefined}
              >
                <span className="sidebar__icon">
                  <Icon size={19} strokeWidth={1.9} />
                </span>
                <span className="sidebar__label">{item.label}</span>
                {item.dot && <span className="sidebar__dot" />}
                {item.count > 0 && (
                  <span key={item.count} className="sidebar__count">
                    {item.count > 99 ? "99+" : item.count}
                  </span>
                )}
              </NavLink>
            );
          })}
      </nav>

      <div className="sidebar__foot">
        <div className="sidebar__tools">
          <TelegramConnectMenu />
          <ThemeSwitch />
        </div>
        <LangSelect className="lang-select--side" />
        <div className="sidebar__user">
          <ProfileMenu onSwitchRole={onSwitchRole} />
          <span className="sidebar__who">
            <b>{user.name}</b>
            <small>{isFactory ? t.appNav.factoryRole : t.appNav.dealerRole}</small>
          </span>
        </div>
        <button
          type="button"
          className="sidebar__logout"
          title={t.appNav.logout}
          onClick={() => {
            logout();
            navigate("/login");
          }}
        >
          <LogOut size={17} />
          <span className="sidebar__label">{t.appNav.logout}</span>
        </button>
      </div>
    </aside>
  );
}

const SECTION_ORDER = ["overview", "notifications", "line-down", "requests", "stock", "handover", "loans", "risk", "monitor"];

/**
 * Each section has its own resting spot on the city map. Changing section glides the
 * map there slowly, in the direction you moved in the sidebar. No zooming.
 */
function useMapGlide(pathname) {
  useEffect(() => {
    const map = document.querySelector(".city-host");
    if (!map) return;
    const rank = Math.max(0, SECTION_ORDER.indexOf(pathname.split("/")[2]));
    const t = rank / (SECTION_ORDER.length - 1) - 0.5;
    map.style.translate = `${Math.round(t * -24)}px ${Math.round(t * -56)}px`;
  }, [pathname]);
}

const LOADER_MS = 900;

/** True for a moment after the route changes; the page mounts once it turns false. */
function useSectionLoading(pathname) {
  const [shown, setShown] = useState(pathname);
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (shown === pathname) return;
    const id = setTimeout(() => setShown(pathname), reduced ? 0 : LOADER_MS);
    return () => clearTimeout(id);
  }, [pathname, shown, reduced]);
  return !reduced && shown !== pathname;
}

/** True for the first few seconds after a login, so the shell can play its entrance. */
function useLoginEntrance() {
  const [entering, setEntering] = useState(() => sessionStorage.getItem("nextbay-just-logged-in") === "1");
  useEffect(() => {
    if (!entering) return;
    sessionStorage.removeItem("nextbay-just-logged-in");
    const id = setTimeout(() => setEntering(false), 3200);
    return () => clearTimeout(id);
  }, [entering]);
  return entering;
}

function ShellInner() {
  const { user, t, switchRole, activeHandover, incomingAlerts, authMode } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const d = t.dash;
  const isFactory = user.role === "factory";
  const desktop = useIsDesktop();
  useReveal(location.pathname);
  useMapGlide(location.pathname);
  const loadingSection = useSectionLoading(location.pathname);
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const entering = useLoginEntrance();

  const variant = location.pathname.startsWith("/app/overview")
    ? "overview"
    : location.pathname.startsWith("/app/monitor")
      ? "monitor"
      : "console";

  // Scroll to top on route change (pages are long now)
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const navItems = [
    { to: "/app/overview", label: d.nav.overview, icon: LayoutDashboard },
    ...(isFactory ? [{ to: "/app/line-down", label: t.appNav.lineDown, icon: AlertTriangle, danger: true, mobileOnly: true }] : []),
    { to: "/app/requests", label: t.appNav.requests, icon: Radio, dot: incomingAlerts.some((a) => a.status === "pending") },
    { to: "/app/stock", label: t.appNav.stock, icon: Package },
    { to: "/app/handover", label: t.appNav.handover, icon: ShieldCheck, dot: Boolean(activeHandover) },
    { to: "/app/loans", label: t.appNav.loans, icon: Handshake },
    { to: "/app/risk", label: t.up.risk.nav, icon: ShieldAlert, desktopOnly: true },
    { to: "/app/monitor", label: d.nav.monitor, icon: Activity, desktopOnly: true },
  ];

  const handleRoleSwitch = async () => {
    try {
      await switchRole();
    } catch (err) {
      window.alert(err?.message || t.flow.genericError);
    }
    navigate("/app/overview");
  };

  return (
    <div className={`shell shell--${variant}${desktop ? " shell--side" : ""}${desktop && collapsed ? " is-collapsed" : ""}${entering ? " is-entering" : ""}`}>
      <span key={`route-${location.pathname}`} className="route-sweep" aria-hidden="true" />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {desktop ? (
        <Sidebar navItems={navItems} collapsed={collapsed} onToggle={toggleCollapsed} onSwitchRole={handleRoleSwitch} />
      ) : (
      <header className="topnav" role="banner">
        <button type="button" className="topnav__brand" onClick={() => navigate("/app/overview")} aria-label="NextBay — overview">
          <BrandLogo size={34} />
          <span className="topnav__wordmark">
            NextBay
            <small>{user.unit.name}</small>
          </span>
        </button>

        <nav className="topnav__links" aria-label="Primary">
          {navItems.filter((i) => !i.mobileOnly).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `topnav__link ${isActive ? "is-active" : ""} ${item.danger ? "is-danger" : ""}`}
                title={item.label}
              >
                <Icon size={15} strokeWidth={2} />
                <span className="topnav__link-label">{item.label}</span>
                {item.dot && <span className="topnav__dot" />}
              </NavLink>
            );
          })}
        </nav>

        <div className="topnav__actions">
          <ThemeSwitch />
          <LangSelect className="hide-sm" />
          <TelegramConnectMenu />
          <NotificationsMenu />
          {isFactory && (
            <button
              type="button"
              className="btn-pill btn-pill--primary btn-pill--sm topnav__cta"
              onClick={() => navigate("/app/line-down")}
            >
              <AlertTriangle size={15} />
              <span className="hide-sm">{t.appNav.lineDown}</span>
            </button>
          )}
          <ProfileMenu onSwitchRole={handleRoleSwitch} />
        </div>
      </header>
      )}

      {authMode === "demo" && (
        <div role="status" className="offline-banner">
          {t.flow.offlineBanner}
        </div>
      )}

      <ConnectionBanner />

      {loadingSection && <SectionLoader pathname={location.pathname} />}
      <main id="main" key={location.pathname} className={`shell__main page-enter shell__main--${variant}`}>
        <ErrorBoundary>
          {loadingSection ? null : variant === "console" ? (
            <div className="console">
              <Outlet />
            </div>
          ) : (
            <Outlet />
          )}
        </ErrorBoundary>
      </main>

      <nav className="bottomnav" aria-label="Primary mobile" style={{ "--tabs": navItems.filter((i) => !i.desktopOnly).length }}>
        {navItems
          .filter((i) => !i.desktopOnly)
          .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `bottomnav__link ${isActive ? "is-active" : ""} ${item.danger ? "is-danger" : ""}`}
              >
                <Icon size={19} strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.dot && <span className="topnav__dot" />}
              </NavLink>
            );
          })}
      </nav>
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
