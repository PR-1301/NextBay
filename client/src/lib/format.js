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
