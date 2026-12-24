import crypto from "node:crypto";
import express from "express";
import multer from "multer";
import { env } from "../config/env.js";
import { pool, query } from "../db/pool.js";
import {
  clearAuthCookie,
  hashPassword,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  VALID_UNIT_TYPES,
  verifyPassword,
} from "../middleware/auth.js";
import {
  approvalView,
  logVerification,
  MAX_DOCUMENT_BYTES,
  processDocumentUpload,
  reapplyState,
  refreshChecks,
  VerificationError,
} from "../services/verification.js";
import { invalidateApprovalCache } from "../middleware/approval.js";
import { REG_TYPES, validateRegistration } from "../services/registration.js";
import { formatAddress, validateAddressFields, verifyAddress } from "../services/address.js";

const router = express.Router();
const documentMulter = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_DOCUMENT_BYTES } });
// Upload errors (such as a file over 5 MB) become a clear 4xx message instead of a 500.
const documentUpload = {
  single: (field) => (req, res, next) =>
    documentMulter.single(field)(req, res, (err) => {
      if (!err) return next();
      if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "The document must be 5 MB or smaller." });
      return res.status(400).json({ error: "The document could not be read. Please try again." });
    }),
};
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_USERNAME = 40;
const MAX_PASSWORD = 128;
// Compared against when a login names an unknown user, so both paths cost the same.
const DUMMY_HASH = hashPassword("not-a-real-password");

export function formatAuthResponse(row) {
  return {
    user: {
      id: row.user_id,
      unitId: row.unit_id,
      name: row.user_name,
      username: row.username || null,
      isDemo: Boolean(row.is_demo),
    },
    unit: {
      id: row.unit_id,
      companyName: row.company_name,
      name: row.unit_name,
      unitType: row.unit_type,
      clusterId: row.cluster_id,
      lat: row.lat,
      lng: row.lng,
      address: row.address,
      phone: row.phone,
      trustScore: row.trust_score,
      credits: row.credits,
      hourlyDowntimeCost: row.hourly_downtime_cost,
      machines: row.machines,
      ...approvalView(row),
    },
  };
}

export const AUTH_SELECT = `
  SELECT u.id AS user_id, u.name AS user_name, u.username, u.password_hash, u.is_demo,
         un.id AS unit_id, un.company_name, un.name AS unit_name, un.unit_type,
         un.cluster_id, un.lat, un.lng, un.address, un.phone,
         un.trust_score, un.credits, un.hourly_downtime_cost, un.machines,
         un.approval_status, un.decision_reason, un.reapply_after, un.reapply_count,
         un.doc_path, un.auto_checks, un.reg_type, un.reg_number, un.email,
         un.address_line, un.city, un.state, un.pincode
  FROM users u
  JOIN units un ON un.id = u.unit_id
`;

// POST /api/auth/signup — create company/unit + user with username & scrypt-hashed password
router.post("/signup", async (req, res, next) => {
  const {
    username,
    password,
    companyName,
    unitName,
    unitType = "factory",
    contactName,
    addressLine = "",
    city = "",
    state = "",
    pincode = "",
    phone = "",
    hourlyDowntimeCost = 15000,
    machines = [],
    email = "",
    regType = "gstin",
    regNumber = "",
  } = req.body || {};

  // Only plain strings are accepted; anything else (numbers, objects, arrays) is treated as empty.
  const asText = (v) => (typeof v === "string" ? v.trim() : "");
  const normalizedUsername = asText(username).toLowerCase();
  const resolvedCompany = asText(companyName) || asText(unitName);
  const resolvedUnit = asText(unitName) || asText(companyName);
  const contact = asText(contactName);
  const phoneText = asText(phone);

  if (
    !normalizedUsername ||
    normalizedUsername.length < 3 ||
    normalizedUsername.length > MAX_USERNAME ||
    !/^[a-z0-9._-]+$/.test(normalizedUsername)
  ) {
    return res.status(400).json({
      error: "username must be at least 3 characters (letters, numbers, ., _, -)",
    });
  }
  if (typeof password !== "string" || password.length < 6) {
    return res.status(400).json({ error: "password must be at least 6 characters" });
  }
  if (password.length > MAX_PASSWORD) {
    return res.status(400).json({ error: `password must be ${MAX_PASSWORD} characters or fewer` });
  }
  if (!resolvedCompany || !contact) {
    return res.status(400).json({ error: "companyName (or unitName) and contactName are required" });
  }
  if (resolvedCompany.length > 120 || resolvedUnit.length > 120 || contact.length > 80) {
    return res.status(400).json({ error: "Company, unit and contact names are too long" });
  }
  if (phoneText && !/^[0-9+()\-\s]{6,20}$/.test(phoneText)) {
    return res.status(400).json({ error: "phone must be 6-20 digits (spaces, +, -, ( ) allowed)" });
  }
  if (!VALID_UNIT_TYPES.includes(unitType)) {
    return res
      .status(400)
      .json({ error: `Invalid unitType. Must be one of: ${VALID_UNIT_TYPES.join(", ")}` });
  }

  const normalizedEmail = asText(email).toLowerCase();
  if (!EMAIL_PATTERN.test(normalizedEmail) || normalizedEmail.length > 200) {
    return res.status(400).json({ error: "A valid email address is required" });
  }
  if (!REG_TYPES.includes(regType)) {
    return res.status(400).json({ error: `regType must be one of: ${REG_TYPES.join(", ")}` });
  }
  const registration = validateRegistration(regType, regNumber);
  if (!registration.ok) {
    return res.status(400).json({ error: registration.reason });
  }

  const addressFields = validateAddressFields({ addressLine, city, state, pincode });
  if (!addressFields.ok) {
    return res.status(400).json({ error: addressFields.reason });
  }
  // Pincode directory and map lookups: run before the database transaction opens.
  let verified;
  try {
    verified = await verifyAddress(addressFields.value);
  } catch (err) {
    return next(err);
  }
  if (verified.rejected) {
    return res.status(400).json({ error: verified.rejected });
  }
  const fullAddress = formatAddress(addressFields.value);

  const unitId = `unit-${crypto.randomUUID().slice(0, 8)}`;
  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const passwordHash = hashPassword(password);
  const downtimeCost = Math.min(Math.max(Number(hourlyDowntimeCost) || 0, 0), 100_000_000);
  const machineList = Array.isArray(machines)
    ? machines.filter((m) => typeof m === "string" && m.trim()).map((m) => m.trim().slice(0, 60)).slice(0, 30)
    : [];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: existing } = await client.query(
      `SELECT 1 FROM users WHERE LOWER(username) = $1 LIMIT 1`,
      [normalizedUsername]
    );
    if (existing.length > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Username is already taken" });
    }

    const { rows: sameNumber } = await client.query(
      `SELECT 1 FROM units WHERE UPPER(reg_number) = $1 AND approval_status <> 'denied' LIMIT 1`,
      [registration.value]
    );
    if (sameNumber.length > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This registration number is already registered. Contact support if this is a mistake." });
    }

    await client.query(
      `INSERT INTO units (id, company_name, name, unit_type, cluster_id, lat, lng, address, phone, hourly_downtime_cost, machines,
                          approval_status, email, reg_type, reg_number,
                          address_line, city, state, district, pincode, geo_precision, address_check)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, 'pending', $12, $13, $14,
               $15, $16, $17, $18, $19, $20, $21::jsonb)`,
      [
        unitId,
        resolvedCompany,
        resolvedUnit,
        unitType,
        verified.clusterId,
        verified.lat,
        verified.lng,
        fullAddress,
        phoneText,
        downtimeCost,
        JSON.stringify(machineList),
        normalizedEmail,
        regType,
        registration.value,
        addressFields.value.addressLine,
        addressFields.value.city,
        addressFields.value.state,
        verified.district,
        addressFields.value.pincode,
        verified.geoPrecision,
        JSON.stringify(verified.check),
      ]
    );
    await client.query(
      `INSERT INTO verification_log (unit_id, action, actor) VALUES ($1, 'submitted', $2)`,
      [unitId, normalizedUsername]
    );

    await client.query(
      `INSERT INTO users (id, unit_id, name, username, password_hash, is_demo)
       VALUES ($1, $2, $3, $4, $5, FALSE)`,
      [userId, unitId, contact, normalizedUsername, passwordHash]
    );

    const { rows } = await client.query(`${AUTH_SELECT} WHERE u.id = $1`, [userId]);

    await client.query("COMMIT");

    const payload = formatAuthResponse(rows[0]);
    const token = signAuthToken({
      id: payload.user.id,
      unit_id: payload.user.unitId,
      name: payload.user.name,
    });
    setAuthCookie(res, token);

    // Basic checklist now; it is refreshed when a document is uploaded.
    try {
      await refreshChecks(unitId);
    } catch (err) {
      console.warn(`[verification] checklist failed for ${unitId}: ${err.message}`);
    }

    return res.status(201).json(payload);
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505") {
      return res.status(409).json({ error: "Username is already taken" });
    }
    return next(err);
  } finally {
    client.release();
  }
});

// POST /api/auth/login — authenticate with username & password
router.post("/login", async (req, res, next) => {
  try {
    const { username, password, rememberMe = true } = req.body || {};
    const normalizedUsername = typeof username === "string" ? username.trim().toLowerCase() : "";

    if (!normalizedUsername || typeof password !== "string" || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }
    if (normalizedUsername.length > MAX_USERNAME || password.length > MAX_PASSWORD) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    const { rows } = await query(
      `${AUTH_SELECT} WHERE LOWER(u.username) = $1 LIMIT 1`,
      [normalizedUsername]
    );

    const row = rows[0];
    // Hash even when the user is unknown, so response time does not reveal which usernames exist.
    const passwordOk = verifyPassword(password, row ? row.password_hash : DUMMY_HASH);
    if (!row || !passwordOk) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    const payload = formatAuthResponse(row);
    const token = signAuthToken({
      id: payload.user.id,
      unit_id: payload.user.unitId,
      name: payload.user.name,
    });
    setAuthCookie(res, token, { rememberMe: Boolean(rememberMe) });

    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/logout — clear HttpOnly session cookie
router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  return res.json({ ok: true });
});

// GET /api/auth/me — current authenticated user & unit
router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query(`${AUTH_SELECT} WHERE u.id = $1`, [req.auth.userId]);

    if (rows.length === 0) {
      return res.status(404).json({ error: "User no longer exists" });
    }

    return res.json(formatAuthResponse(rows[0]));
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/password — change your own password (the current one is required)
router.post("/password", requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > MAX_PASSWORD) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }
    if (typeof newPassword !== "string" || newPassword.length < 6 || newPassword.length > MAX_PASSWORD) {
      return res.status(400).json({ error: `New password must be 6 to ${MAX_PASSWORD} characters` });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ error: "New password must be different from the current one" });
    }

    const { rows } = await query(`SELECT password_hash, is_demo FROM users WHERE id = $1`, [req.auth.userId]);
    const row = rows[0];
    if (!row || row.is_demo || !row.password_hash) {
      return res.status(400).json({ error: "Demo accounts do not have a password" });
    }
    // 400, not 401: the session is fine, and the app treats 401 as "signed out".
    if (!verifyPassword(currentPassword, row.password_hash)) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hashPassword(newPassword), req.auth.userId]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ---- Company approval: what a not-yet-approved company can do ----

async function loadOwnUnit(unitId) {
  const { rows } = await query(`SELECT * FROM units WHERE id = $1`, [unitId]);
  return rows[0] || null;
}

function asVerificationError(err, res, next) {
  if (err instanceof VerificationError) return res.status(err.status).json({ error: err.message });
  if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "The document must be 5 MB or smaller." });
  return next(err);
}

// GET /api/auth/verification — own approval status
router.get("/verification", requireAuth, async (req, res, next) => {
  try {
    const unit = await loadOwnUnit(req.auth.unitId);
    if (!unit) return res.status(404).json({ error: "Company not found" });
    return res.json(approvalView(unit));
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/verification/document — upload a registration document while waiting
router.post("/verification/document", requireAuth, documentUpload.single("document"), async (req, res, next) => {
  try {
    const unit = await loadOwnUnit(req.auth.unitId);
    if (!unit) return res.status(404).json({ error: "Company not found" });
    if (unit.approval_status !== "pending") {
      return res.status(409).json({ error: "A document can only be added while the request is waiting for review." });
    }
    const upload = await processDocumentUpload(unit.id, req.file);
    const checks = await refreshChecks(unit.id, { upload });
    await logVerification(unit.id, "document_uploaded", req.auth.name || "company");
    return res.status(201).json({ ok: true, summary: checks?.summary || null });
  } catch (err) {
    return asVerificationError(err, res, next);
  }
});

// POST /api/auth/verification/resubmit — corrected details after a denial (once, after the wait)
router.post("/verification/resubmit", requireAuth, documentUpload.single("document"), async (req, res, next) => {
  try {
    const unit = await loadOwnUnit(req.auth.unitId);
    if (!unit) return res.status(404).json({ error: "Company not found" });

    const { canReapply, finalDenial } = reapplyState(unit);
    if (!canReapply) {
      return res.status(409).json({
        error: finalDenial
          ? "This request cannot be resubmitted again. If you are a genuine business, please contact our support team by email."
          : "You can apply again once the waiting period is over.",
      });
    }

    const regType = String(req.body?.regType || unit.reg_type || "");
    const registration = validateRegistration(regType, req.body?.regNumber ?? unit.reg_number);
    if (!registration.ok) return res.status(400).json({ error: registration.reason });

    let email = unit.email;
    if (req.body?.email) {
      const newEmail = String(req.body.email).trim().toLowerCase();
      if (!EMAIL_PATTERN.test(newEmail)) return res.status(400).json({ error: "A valid email address is required" });
      email = newEmail;
    }

    const { rows: sameNumber } = await query(
      `SELECT 1 FROM units WHERE UPPER(reg_number) = $1 AND id <> $2 AND approval_status <> 'denied' LIMIT 1`,
      [registration.value, unit.id]
    );
    if (sameNumber.length > 0) {
      return res.status(409).json({ error: "This registration number is already registered." });
    }

    const companyName = req.body?.companyName === undefined ? unit.company_name : String(req.body.companyName).trim();
    if (!companyName || companyName.length > 120) return res.status(400).json({ error: "Enter the company name (up to 120 characters)." });

    // Looked up again only if it changed or was never found, so a place set by an admin is kept.
    let place = null;
    if (["addressLine", "city", "state", "pincode"].some((k) => req.body?.[k] !== undefined)) {
      const checked = validateAddressFields({
        addressLine: req.body.addressLine ?? unit.address_line,
        city: req.body.city ?? unit.city,
        state: req.body.state ?? unit.state,
        pincode: req.body.pincode ?? unit.pincode,
      });
      if (!checked.ok) return res.status(400).json({ error: checked.reason });
      const a = checked.value;
      const same = a.addressLine === unit.address_line && a.city === unit.city && a.state === unit.state && a.pincode === unit.pincode;
      if (!same || unit.lat === null) {
        const verified = await verifyAddress(a);
        if (verified.rejected) return res.status(400).json({ error: verified.rejected });
        place = { ...a, ...verified };
      }
    }

    const upload = req.file ? await processDocumentUpload(unit.id, req.file) : null;

    // The status check makes a double click count once.
    const { rowCount } = await query(
      `UPDATE units SET approval_status = 'pending', reg_type = $2, reg_number = $3, email = $4,
              name = CASE WHEN name = company_name THEN $5 ELSE name END, company_name = $5,
              reapply_count = reapply_count + 1, reapply_after = NULL, submitted_at = NOW()
       WHERE id = $1 AND approval_status = 'denied'`,
      [unit.id, regType, registration.value, email, companyName]
    );
    if (rowCount === 0) return res.status(409).json({ error: "This request was already sent." });
    if (place) {
      await query(
        `UPDATE units SET address = $2, address_line = $3, city = $4, state = $5, district = $6, pincode = $7,
                cluster_id = $8, lat = $9, lng = $10, geo_precision = $11, address_check = $12::jsonb
         WHERE id = $1`,
        [
          unit.id, formatAddress(place), place.addressLine, place.city, place.state, place.district, place.pincode,
          place.clusterId, place.lat, place.lng, place.geoPrecision, JSON.stringify(place.check),
        ]
      );
    }
    await logVerification(unit.id, "resubmitted", req.auth.name || "company");
    invalidateApprovalCache(unit.id);
    await refreshChecks(unit.id, { upload });

    const fresh = await loadOwnUnit(unit.id);
    return res.json(approvalView(fresh));
  } catch (err) {
    return asVerificationError(err, res, next);
  }
});

export default router;
