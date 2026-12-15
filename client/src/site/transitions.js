import { prefersReducedMotion } from "./useSiteTheme";

/**
 * "Shutter" page transition: amber/navy blades sweep across, the route changes
 * underneath, then the blades sweep away. The overlay lives on <body>, so it
 * survives the route change.
 */
export function shutterNavigate(navigate, to, label = "SpareLink") {
  if (prefersReducedMotion() || document.querySelector(".sl-shutter")) {
    navigate(to);
    return;
  }
  const el = document.createElement("div");
  el.className = "sl-shutter";
  el.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 7; i++) {
    const b = document.createElement("span");
    b.className = "sl-shutter__blade";
    b.style.setProperty("--i", String(i));
    el.appendChild(b);
  }
  const mark = document.createElement("span");
  mark.className = "sl-shutter__mark";
  mark.textContent = label;
  el.appendChild(mark);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("is-in"));
  setTimeout(() => {
    navigate(to);
    window.scrollTo(0, 0);
    setTimeout(() => {
      el.classList.add("is-out");
      setTimeout(() => el.remove(), 900);
    }, 160);
  }, 620);
}
