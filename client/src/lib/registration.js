/** Instant checks for registration numbers. The server repeats them; these give feedback without a round trip. */

const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const UDYAM_PATTERN = /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/;

export const normalizeReg = (raw) => String(raw || "").trim().toUpperCase().replace(/\s+/g, "");

function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < first14.length; i += 1) {
    const product = CHARSET.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARSET[(36 - (sum % 36)) % 36];
}

/** Returns true when the number looks right for its type. */
export function isRegNumberValid(type, raw) {
  const v = normalizeReg(raw);
  if (type === "gstin") return GSTIN_PATTERN.test(v) && gstinCheckChar(v.slice(0, 14)) === v[14];
  if (type === "udyam") return UDYAM_PATTERN.test(v);
  return v.length >= 5 && v.length <= 40 && /^[A-Z0-9/\-.]+$/.test(v);
}
