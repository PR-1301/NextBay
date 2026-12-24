import { query as defaultQuery } from "../db/pool.js";

/**
 * Automatic checks for a company's registration details.
 * These never approve anyone on their own: they give the admin a green/red checklist.
 */

export const REG_TYPES = ["gstin", "udyam", "licence"];

const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const UDYAM_PATTERN = /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/;

export function normalizeRegNumber(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

/** Check character of a GSTIN, computed from its first 14 characters (base-36 weighted sum). */
export function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < first14.length; i += 1) {
    const value = CHARSET.indexOf(first14[i]);
    if (value < 0) return null;
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARSET[(36 - (sum % 36)) % 36];
}

export function validateGstin(raw) {
  const gstin = normalizeRegNumber(raw);
  if (gstin.length !== 15 || !GSTIN_PATTERN.test(gstin)) {
    return { ok: false, reason: "A GSTIN has 15 characters, for example 27AAPFU0939F1ZV." };
  }
  const state = Number(gstin.slice(0, 2));
  if (!((state >= 1 && state <= 38) || state === 97 || state === 99)) {
    return { ok: false, reason: "The first two digits of this GSTIN are not a valid state code." };
  }
  if (gstinCheckChar(gstin.slice(0, 14)) !== gstin[14]) {
    return { ok: false, reason: "The last character of this GSTIN does not match. Please re-check the number." };
  }
  return { ok: true, value: gstin };
}

export function validateUdyam(raw) {
  const udyam = normalizeRegNumber(raw);
  if (!UDYAM_PATTERN.test(udyam)) {
    return { ok: false, reason: "A Udyam number looks like UDYAM-MH-00-0000000." };
  }
  return { ok: true, value: udyam };
}

export function validateLicence(raw) {
  const licence = normalizeRegNumber(raw);
  if (licence.length < 5 || licence.length > 40 || !/^[A-Z0-9/\-.]+$/.test(licence)) {
    return { ok: false, reason: "Enter the licence number exactly as printed on the licence (5 to 40 characters)." };
  }
  return { ok: true, value: licence };
}

export function validateRegistration(regType, regNumber) {
  if (!REG_TYPES.includes(regType)) {
    return { ok: false, reason: `Registration type must be one of: ${REG_TYPES.join(", ")}.` };
  }
  if (regType === "gstin") return validateGstin(regNumber);
  if (regType === "udyam") return validateUdyam(regNumber);
  return validateLicence(regNumber);
}

const NAME_STOPWORDS = new Set([
  "pvt", "private", "ltd", "limited", "llp", "co", "company", "corp", "corporation",
  "and", "the", "of", "india", "indian", "enterprises", "enterprise", "industries", "industry",
]);

function nameTokens(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !NAME_STOPWORDS.has(t));
}

/** 0..1 overlap between two company names (ignores Pvt/Ltd style words). */
export function nameSimilarity(a, b) {
  const ta = new Set(nameTokens(a));
  const tb = new Set(nameTokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared / Math.max(ta.size, tb.size);
}

function check(key, label, status, detail) {
  return { key, label, status, detail };
}

/**
 * Builds the checklist for one company.
 * `document` is what the document reader found (or null when nothing was read).
 * `queryFn` is injectable for tests.
 */
export async function runAutoChecks(
  { unitId, companyName, regType, regNumber, email, phone, addressCheck = null, document = null, hasDocument = false },
  queryFn = defaultQuery
) {
  const checks = [];

  const validated = validateRegistration(regType, regNumber);
  const typeLabel = regType === "gstin" ? "GSTIN" : regType === "udyam" ? "Udyam" : "Licence";
  if (!validated.ok) {
    checks.push(check("number_format", `${typeLabel} number`, "fail", validated.reason));
  } else if (regType === "licence") {
    checks.push(check("number_format", `${typeLabel} number`, "warn", "Licence numbers cannot be checked automatically. Review the document."));
  } else {
    checks.push(check("number_format", `${typeLabel} number`, "pass", "Format and check digit are valid."));
  }

  const normalized = validated.ok ? validated.value : normalizeRegNumber(regNumber);
  if (normalized) {
    const { rows } = await queryFn(
      `SELECT id, company_name FROM units
       WHERE UPPER(reg_number) = $1 AND id <> $2 AND approval_status <> 'denied' LIMIT 3`,
      [normalized, unitId]
    );
    checks.push(
      rows.length
        ? check("duplicate_number", "Registration number is new", "fail", `Already used by: ${rows.map((r) => r.company_name).join(", ")}.`)
        : check("duplicate_number", "Registration number is new", "pass", "No other company uses this number.")
    );
  }

  if (email) {
    const { rows } = await queryFn(
      `SELECT company_name FROM units WHERE LOWER(email) = $1 AND id <> $2 LIMIT 3`,
      [String(email).trim().toLowerCase(), unitId]
    );
    checks.push(
      rows.length
        ? check("duplicate_email", "Email is new", "warn", `Also used by: ${rows.map((r) => r.company_name).join(", ")}.`)
        : check("duplicate_email", "Email is new", "pass", "No other company uses this email.")
    );
  }

  const cleanPhone = String(phone || "").replace(/\D/g, "");
  if (cleanPhone.length >= 8) {
    const { rows } = await queryFn(
      `SELECT company_name FROM units
       WHERE REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') = $1 AND id <> $2 LIMIT 3`,
      [cleanPhone, unitId]
    );
    checks.push(
      rows.length
        ? check("duplicate_phone", "Phone is new", "warn", `Also used by: ${rows.map((r) => r.company_name).join(", ")}.`)
        : check("duplicate_phone", "Phone is new", "pass", "No other company uses this phone number.")
    );
  }

  if (addressCheck?.pincode) {
    checks.push(check("pincode_match", "Pincode matches city and state", addressCheck.pincode.status, addressCheck.pincode.detail));
  }
  if (addressCheck?.location) {
    checks.push(check("location", "Address found on the map", addressCheck.location.status, addressCheck.location.detail));
  }

  if (!hasDocument) {
    checks.push(check("document", "Document", "skipped", "No document uploaded yet."));
  } else if (!document) {
    checks.push(check("document", "Document", "warn", "Uploaded, but it could not be read automatically. Open it and check by eye."));
  } else {
    if (document.registrationNumber) {
      const found = normalizeRegNumber(document.registrationNumber);
      checks.push(
        found && normalized && found.replace(/[^A-Z0-9]/g, "") === normalized.replace(/[^A-Z0-9]/g, "")
          ? check("document_number", "Document number matches", "pass", "The number on the document matches the number entered.")
          : check("document_number", "Document number matches", "fail", `The document shows ${found || "a different number"}.`)
      );
    } else {
      checks.push(check("document_number", "Document number matches", "warn", "No registration number could be read from the document."));
    }
    if (document.legalName) {
      const score = nameSimilarity(companyName, document.legalName);
      checks.push(
        score >= 0.5
          ? check("document_name", "Document name matches", "pass", `Document shows "${document.legalName}".`)
          : check("document_name", "Document name matches", "fail", `Document shows "${document.legalName}", but the company entered "${companyName}".`)
      );
    } else {
      checks.push(check("document_name", "Document name matches", "warn", "No company name could be read from the document."));
    }
  }

  const failed = checks.some((c) => c.status === "fail");
  const attention = checks.some((c) => c.status === "warn" || c.status === "skipped");
  return {
    summary: failed ? "red" : attention ? "review" : "green",
    checks,
    document: document || null,
    ranAt: new Date().toISOString(),
  };
}
