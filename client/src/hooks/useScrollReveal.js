import { useEffect, useRef, useState } from "react";

export function useScrollReveal(threshold = 0.12, repeat = true) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            if (!repeat) observer.unobserve(entry.target);
          } else if (repeat) {
            setIsVisible(false);
          }
        });
      },
      { threshold, rootMargin: "-40px 0px -40px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, repeat]);

  return [ref, isVisible];
}
