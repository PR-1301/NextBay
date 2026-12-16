import { useLayoutEffect } from "react";
import { prefersReducedMotion } from "../site/useSiteTheme";

// [selector, animation, stagger between siblings in ms]
const TARGETS = [
  [".sx-hero__copy > *", "up", 110],
  [".sx-hero__stage", "zoom", 0],
  [".sx-conveyor", "up", 0],
  [".lnm > .lnm-head", "up", 0],
  [".lnm > :not(.lnm-head):not(.lnm-sources)", "zoom", 0],
  [".lnm-sources > li", "up", 90],
  [".sx-step", "left", 0],
  [".sx-sim-wrap", "right", 0],
  [".sx-footnote", "up", 0],
  [".sx-footer__grid > div", "up", 120],
  [".sx-footer__bar", "up", 0],
];

/** Plays an entrance animation on landing elements each time they scroll into view. */
export function useLandingMotion() {
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    const root = document.querySelector(".sx");
    if (!root) return;
    const seen = new Set();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          const el = e.target;
          if (!e.isIntersecting) el.dataset.anim = "wait";
          else if (el.dataset.anim === "wait") {
            el.dataset.from = e.boundingClientRect.top < 0 ? "above" : "below";
            el.dataset.anim = "in";
          }
        });
      },
      { threshold: [0, 0.08] }
    );
    const scan = () => {
      TARGETS.forEach(([selector, kind, stagger]) => {
        root.querySelectorAll(selector).forEach((el, i) => {
          if (seen.has(el)) return;
          seen.add(el);
          el.dataset.kind = kind;
          el.dataset.anim = "wait";
          el.style.setProperty("--anim-delay", `${i * stagger}ms`);
          io.observe(el);
        });
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    const map = root.querySelector(".sx-map-wrap");
    if (map) mo.observe(map, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      seen.forEach((el) => delete el.dataset.anim);
    };
  }, []);
}
