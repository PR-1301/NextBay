import { useSyncExternalStore } from "react";
import { useApp } from "../context/useApp";

function subscribe(onChange) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Says so when the screen may be out of date: no network, or live updates have dropped. */
export function ConnectionBanner() {
  const { t, liveDown, authMode } = useApp();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (authMode !== "live" || (online && !liveDown)) return null;
  return (
    <div role="status" className="offline-banner">
      {online ? t.flow.reconnecting : t.flow.youAreOffline}
    </div>
  );
}
