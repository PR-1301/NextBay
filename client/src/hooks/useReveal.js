import { useLayoutEffect } from "react";
import { prefersReducedMotion } from "../site/useSiteTheme";

// Blocks that rise in as they enter the viewport. The Overview runs its own choreography.
const TARGETS = [
  ".console .glass-panel:not(.modal-pop):not([data-morph])",
  ".console .notif",
  ".console .notif-empty",
  ".monitor .mon-kpi",
  ".monitor .mon-panel",
].join(",");

/**
 * Marks cards with data-reveal-state="wait" until they are on screen, then "in".
 * A MutationObserver picks up cards added later (tab switches, loaded data, search results).
 * CSS does the animating, and also holds chart animations until their card is visible.
 */
export function useReveal(routeKey) {
  useLayoutEffect(() => {
    const main = document.getElementById("main");
    if (!main || prefersReducedMotion()) return;
    const seen = new WeakSet();
    const timers = new Set();
    const io = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .forEach((e, i) => {
            const el = e.target;
            io.unobserve(el);
            el.style.setProperty("--reveal-delay", `${Math.min(i, 8) * 70}ms`);
            el.dataset.revealState = "in";
            // drop the attribute afterwards so hover transforms are free again
            const id = setTimeout(() => {
              timers.delete(id);
              delete el.dataset.revealState;
            }, 1500);
            timers.add(id);
          });
      },
      { threshold: 0.06 }
    );
    const scan = () => {
      main.querySelectorAll(TARGETS).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        if (el.parentElement?.closest(TARGETS)) return; // the outer card carries it
        el.dataset.revealState = "wait";
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(main, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
      timers.forEach(clearTimeout);
      main.querySelectorAll("[data-reveal-state]").forEach((el) => delete el.dataset.revealState);
    };
  }, [routeKey]);
}
