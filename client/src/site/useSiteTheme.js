import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * Light / dark theme for the public site (landing, login, signup) only.
 * Persisted in localStorage and kept in sync across those pages.
 */
const KEY = "sparelink-site-theme";
const EVT = "sparelink-site-theme";

function initialTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia?.("(prefers-color-scheme: light)")?.matches ? "light" : "dark";
}

export const prefersReducedMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

export function useSiteTheme() {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    const onChange = (e) => setTheme(e.detail);
    window.addEventListener(EVT, onChange);
    return () => window.removeEventListener(EVT, onChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* storage unavailable */
    }
    document.documentElement.style.colorScheme = theme;
    return () => {
      document.documentElement.style.colorScheme = "";
    };
  }, [theme]);

  /** Toggle with a circular "iris" reveal from the click point (View Transitions API). */
  const toggle = useCallback(
    (event) => {
      const next = theme === "dark" ? "light" : "dark";
      const apply = () => {
        setTheme(next);
        window.dispatchEvent(new CustomEvent(EVT, { detail: next }));
      };
      if (!document.startViewTransition || prefersReducedMotion()) return apply();
      const x = event?.clientX ?? window.innerWidth - 80;
      const y = event?.clientY ?? 40;
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const vt = document.startViewTransition(() => flushSync(apply));
      vt.ready
        .then(() =>
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 700, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" }
          )
        )
        .catch(() => {});
    },
    [theme]
  );

  return [theme, toggle];
}
