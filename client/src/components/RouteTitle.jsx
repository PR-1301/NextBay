import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "../context/useApp";

const DEFAULT_TITLE = "NextBay — Industrial Spare-Part Exchange";

/** Names the browser tab after the screen, with the number of requests waiting for a reply. */
export function RouteTitle() {
  const { pathname } = useLocation();
  const { t, incomingAlerts } = useApp();
  const inApp = pathname.startsWith("/app/");
  const waiting = inApp ? incomingAlerts.filter((a) => a.status === "pending").length : 0;
  const labels = {
    "/login": t.flow.titleLogin,
    "/signup": t.flow.titleSignup,
    "/app/overview": t.dash.nav.overview,
    "/app/monitor": t.dash.nav.monitor,
    "/app/notifications": t.dash.nav.notifications,
    "/app/line-down": t.appNav.lineDown,
    "/app/requests": t.appNav.requests,
    "/app/stock": t.appNav.stock,
    "/app/handover": t.appNav.handover,
    "/app/loans": t.appNav.loans,
    "/app/risk": t.up.risk.nav,
    "/demo": t.up.demo.title,
  };
  const label = labels[pathname];

  useEffect(() => {
    const count = waiting > 0 ? `(${waiting}) ` : "";
    document.title = label ? `${count}${label} · NextBay` : `${count}${DEFAULT_TITLE}`;
  }, [label, waiting]);

  return null;
}
