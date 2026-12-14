/** "{n} units" + {n: 4} → "4 units" */
export function fmt(str, vars = {}) {
  return String(str ?? "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

export function formatINR(n) {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

/**
 * Safely parses a Date, epoch ms, or ISO timestamp string into epoch milliseconds.
 * Returns null for missing or invalid inputs.
 */
export function parseTimestampMs(ts) {
  if (ts == null || ts === "") return null;
  if (typeof ts === "number") {
    return Number.isFinite(ts) ? ts : null;
  }
  if (ts instanceof Date) {
    const ms = ts.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(String(ts));
  return Number.isFinite(ms) ? ms : null;
}

export function minutesAgo(ts, now = Date.now()) {
  const ms = parseTimestampMs(ts);
  if (ms === null) return null;
  return Math.max(0, Math.round((now - ms) / 60000));
}

export function formatRelativeTime(ts, now = Date.now(), labels = {}) {
  const mins = minutesAgo(ts, now);
  if (mins === null) return labels.unavailable || "Time unavailable";
  if (mins < 1) return labels.justNow || "Just now";
  if (mins < 60) return fmt(labels.minAgo || "{n} min ago", { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return fmt(labels.hrAgo || "{n}h ago", { n: hrs });
  const days = Math.floor(hrs / 24);
  return fmt(labels.dayAgo || "{n}d ago", { n: days });
}

export function formatISTTime(ts) {
  const ms = parseTimestampMs(ts);
  if (ms === null) return null;
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return null;
  }
}

/** Picks `one` when n === 1, else `other` (both are fmt templates with {n}). */
export function plural(n, one, other) {
  return fmt(n === 1 ? one : other, { n });
}
