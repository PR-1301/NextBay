/** "{n} units" + {n: 4} → "4 units" */
export function fmt(str, vars = {}) {
  return String(str ?? "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

export function formatINR(n) {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

export function minutesAgo(ts, now = Date.now()) {
  return Math.max(0, Math.round((now - ts) / 60000));
}

/** Picks `one` when n === 1, else `other` (both are fmt templates with {n}). */
export function plural(n, one, other) {
  return fmt(n === 1 ? one : other, { n });
}

/** "5 min ago" in the chosen language. */
export function relativeTime(iso, lang = "en") {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const minutes = Math.round((then - Date.now()) / 60000);
  const rtf = new Intl.RelativeTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { numeric: "auto", style: "short" });
  if (minutes === 0) return rtf.format(0, "second");
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
}
