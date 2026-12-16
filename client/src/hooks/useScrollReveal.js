import { useEffect, useRef, useState } from "react";

/**
 * True once the element is `threshold` visible, false again only after it has
 * left the viewport completely, so reveal animations replay on every visit.
 */
export function useScrollReveal(threshold = 0.15) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) setIsVisible(false);
          else if (entry.intersectionRatio >= threshold) setIsVisible(true);
        });
      },
      { threshold: [0, threshold] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref, isVisible];
}
