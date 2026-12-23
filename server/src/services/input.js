/** Small helpers that keep request bodies to plain, bounded strings and numbers. */

/** A trimmed string of at most `max` characters. Anything that is not a string becomes "". */
export function cleanText(value, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** An integer clamped into [min, max]; falls back to `min` when the value is not a number. */
export function clampInt(value, min, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return min;
  return Math.min(Math.max(n, min), max);
}

/** A money amount from a request body: a finite number from 0 to 10 crore, otherwise null. */
export function parseAmount(value) {
  if (typeof value !== "number" && !(typeof value === "string" && value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? n : null;
}
