import { useCallback } from "react";
import { flushSync } from "react-dom";
import { useApp } from "../context/useApp";

export const prefersReducedMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

/**
 * The one light / dark theme shared by the landing page, auth pages and the dashboard.
 * State lives in AppContext; this adds the circular reveal used by every theme toggle.
 */
export function useSiteTheme() {
  const { theme, toggleTheme } = useApp();

  const toggle = useCallback(
    (event) => {
      if (!document.startViewTransition || prefersReducedMotion()) return toggleTheme();
      // Keyboard activation reports 0,0; reveal from the control itself in that case.
      const box = event?.currentTarget?.getBoundingClientRect?.();
      const x = event?.clientX || (box ? box.left + box.width / 2 : window.innerWidth - 80);
      const y = event?.clientY || (box ? box.top + box.height / 2 : 40);
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const vt = document.startViewTransition(() => flushSync(toggleTheme));
      vt.ready
        .then(() =>
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 700, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" }
          )
        )
        .catch(() => {});
    },
    [toggleTheme]
  );

  return [theme, toggle];
}
