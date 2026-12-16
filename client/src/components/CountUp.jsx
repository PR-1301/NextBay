import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../site/useSiteTheme";

const identity = (n) => String(n);

/** A number that counts up the first time it scrolls into view, and rolls to new values after that. */
export function CountUp({ value, format = identity, duration = 1100 }) {
  const ref = useRef(null);
  const from = useRef(0);
  const target = Number(value) || 0;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      el.textContent = format(target);
      from.current = target;
      return;
    }
    let raf = 0;
    const run = () => {
      const start = from.current;
      let t0 = null;
      const step = (ts) => {
        t0 ??= ts;
        const k = Math.min((ts - t0) / duration, 1);
        const v = Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3)));
        from.current = v;
        el.textContent = format(v);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    el.textContent = format(from.current);
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      run();
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [target, format, duration]);

  return <span ref={ref} className="count-up" />;
}
