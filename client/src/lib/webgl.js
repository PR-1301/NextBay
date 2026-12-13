/** Lightweight capability checks — kept separate so they don't pull three.js into the main bundle. */
export function isWebGLAvailable() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGL2RenderingContext && c.getContext("webgl2"));
  } catch {
    return false;
  }
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

/** "high" = shadows, cars, DPR ≤ 1.75; "low" = no shadows, fewer cars, DPR ≤ 1.25, 30 fps cap. */
export function forcedQuality() {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search).get("city");
  return q === "high" || q === "low" ? q : null;
}

export function detectQuality() {
  if (typeof window === "undefined") return "low";
  const forced = forcedQuality();
  if (forced) return forced;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 8;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  if (prefersReducedMotion() || cores <= 4 || mem <= 4 || small) return "low";
  return "high";
}
