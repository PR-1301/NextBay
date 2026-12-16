import { useCallback, useLayoutEffect, useRef } from "react";

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

/**
 * Morphs one [data-morph] card into another across a view change: call capture() right
 * before switching, and the next card grows or shrinks from the previous card's box.
 */
export function useCardMorph(viewKey) {
  const from = useRef(null);
  const capture = useCallback(() => {
    const el = document.querySelector("#main [data-morph]");
    if (!el) return;
    const r = el.getBoundingClientRect();
    from.current = { left: r.left, top: r.top, width: r.width, height: r.height, radius: getComputedStyle(el).borderRadius };
  }, []);

  useLayoutEffect(() => {
    const a = from.current;
    const el = document.querySelector("#main [data-morph]");
    if (!a || !el) return;
    from.current = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    el.getAnimations().forEach((x) => x.cancel());
    const b = el.getBoundingClientRect();
    const px = (n) => `${n}px`;
    const size = (w, h) => ({ width: px(w), maxWidth: px(w), height: px(h), minHeight: px(h), overflow: "hidden" });
    const start = { ...size(a.width, a.height), borderRadius: a.radius };
    const end = { ...size(b.width, b.height), borderRadius: getComputedStyle(el).borderRadius };

    // layout re-centres the card as it resizes, so measure where it lands before offsetting it
    const probe = el.animate([start, start], { duration: 1, fill: "both" });
    probe.pause();
    const p = el.getBoundingClientRect();
    probe.cancel();

    const timing = { duration: 620, easing: EASE };
    const anims = [
      el.animate(
        [
          { ...start, translate: `${px(a.left - p.left)} ${px(a.top - p.top)}` },
          { ...end, translate: "0px 0px" },
        ],
        timing
      ),
      ...[...el.children].map((child) =>
        child.animate(
          [{ opacity: 0, filter: "blur(6px)" }, { opacity: 0, filter: "blur(6px)", offset: 0.3 }, { opacity: 1, filter: "blur(0px)" }],
          { duration: 700, easing: "ease" }
        )
      ),
    ];
    return () => anims.forEach((x) => x.cancel());
  }, [viewKey]);

  return capture;
}
