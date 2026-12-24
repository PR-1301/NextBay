import express from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { parseCookies, verifyPassword } from "../middleware/auth.js";
import { invalidateApprovalCache } from "../middleware/approval.js";
import { approvedEmail, deniedEmail, sendEmail } from "../services/mailer.js";
import { isInIndia } from "../services/address.js";
import { createDocumentLink } from "../services/storage.js";
import { suspendCompany } from "../services/suspension.js";
import { logVerification, MAX_REAPPLICATIONS, REAPPLY_WAIT_DAYS, refreshChecks } from "../services/verification.js";

const router = express.Router();

export const ADMIN_COOKIE_NAME = "nextbay_admin";
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
// Admin tokens use a different secret than user tokens, so one can never stand in for the other.
const adminSecret = () => `${env.jwtSecret}:admin`;

function cookieOptions() {
  return { httpOnly: true, sameSite: "lax", secure: env.nodeEnv === "production", path: "/" };
}

export function requireAdmin(req, res, next) {
  const token = parseCookies(req.headers.cookie || "")[ADMIN_COOKIE_NAME];
  if (!token) return res.status(401).json({ error: "Admin sign-in required" });
  try {
    const decoded = jwt.verify(token, adminSecret());
    if (!decoded.adm) throw new Error("not admin");
    req.admin = { id: decoded.sub, username: decoded.username };
    return next();
  } catch {
    return res.status(401).json({ error: "Admin sign-in required" });
  }
}

function toCompany(row) {
  return {
    id: row.id,
    companyName: row.company_name,
    unitName: row.name,
    unitType: row.unit_type,
    clusterId: row.cluster_id,
    address: row.address,
    city: row.city,
    state: row.state,
    district: row.district,
    pincode: row.pincode,
    geoPrecision: row.geo_precision,
    lat: row.lat,
    lng: row.lng,
    phone: row.phone,
    email: row.email,
    contactName: row.contact_name,
    username: row.username,
    isDemo: Boolean(row.is_demo),
    approvalStatus: row.approval_status,
    regType: row.reg_type,
    regNumber: row.reg_number,
    hasDocument: Boolean(row.doc_path),
    autoChecks: row.auto_checks || null,
    decisionReason: row.decision_reason,
    decidedAt: row.decided_at,
    reapplyAfter: row.reapply_after,
    reapplyCount: Number(row.reapply_count || 0),
    submittedAt: row.submitted_at,
    createdAt: row.created_at,
  };
}

const COMPANY_SELECT = `
  SELECT un.*, u.name AS contact_name, u.username, u.is_demo
  FROM units un
  LEFT JOIN LATERAL (
    SELECT name, username, is_demo FROM users WHERE unit_id = un.id ORDER BY created_at ASC LIMIT 1
  ) u ON TRUE
`;

// POST /api/admin/login
router.post("/login", async (req, res, next) => {
  try {
    const username = String(req.body?.username || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!username || !password) return res.status(400).json({ error: "Username and password are required" });

    const { rows } = await query(`SELECT id, username, password_hash FROM admins WHERE username = $1`, [username]);
    const admin = rows[0];
    if (!admin || !verifyPassword(password, admin.password_hash)) {
      return res.status(401).json({ error: "Invalid username or password" });
    }
    const token = jwt.sign({ sub: admin.id, username: admin.username, adm: true }, adminSecret(), { expiresIn: "12h" });
    res.cookie(ADMIN_COOKIE_NAME, token, { ...cookieOptions(), maxAge: ADMIN_SESSION_MS });
    return res.json({ admin: { username: admin.username } });
  } catch (err) {
    return next(err);
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie(ADMIN_COOKIE_NAME, cookieOptions());
  return res.json({ ok: true });
});

router.get("/me", requireAdmin, (req, res) => res.json({ admin: { username: req.admin.username } }));

// GET /api/admin/companies?status=pending|approved|denied&q=text
router.get("/companies", requireAdmin, async (req, res, next) => {
  try {
    const status = String(req.query.status || "");
    const search = String(req.query.q || "").trim();
    // Demo companies are nobody's to approve.
    const where = ["un.sandbox_id IS NULL"];
    const params = [];
    if (["pending", "approved", "denied"].includes(status)) {
      params.push(status);
      where.push(`un.approval_status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search.replace(/[%_]/g, "")}%`);
      where.push(`(un.company_name ILIKE $${params.length} OR un.reg_number ILIKE $${params.length} OR un.email ILIKE $${params.length})`);
    }

    const { rows } = await query(
      `${COMPANY_SELECT} WHERE ${where.join(" AND ")}
       ORDER BY (un.approval_status = 'pending') DESC, un.submitted_at DESC LIMIT 200`,
      params
    );
    const { rows: countRows } = await query(`SELECT approval_status, COUNT(*)::int AS n FROM units WHERE sandbox_id IS NULL GROUP BY approval_status`);
    const counts = { pending: 0, approved: 0, denied: 0 };
    for (const r of countRows) counts[r.approval_status] = r.n;

    return res.json({ companies: rows.map(toCompany), counts });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/companies/:id — details, history and a short-lived document link
router.get("/companies/:id", requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await query(`${COMPANY_SELECT} WHERE un.id = $1`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Company not found" });

    const { rows: history } = await query(
      `SELECT action, actor, reason, created_at FROM verification_log WHERE unit_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [req.params.id]
    );

    let documentUrl = null;
    try {
      documentUrl = await createDocumentLink(rows[0].doc_path);
    } catch (err) {
      console.warn(`[admin] could not create document link for ${req.params.id}: ${err.message}`);
    }

    return res.json({
      company: toCompany(rows[0]),
      documentUrl,
      history: history.map((h) => ({ action: h.action, actor: h.actor, reason: h.reason, at: h.created_at })),
    });
  } catch (err) {
    return next(err);
  }
});

async function loadForDecision(id) {
  const { rows } = await query(
    `SELECT un.id, un.company_name, un.email, un.approval_status, un.reapply_count, un.lat, un.lng, un.reg_number,
            (SELECT name FROM users WHERE unit_id = un.id ORDER BY created_at ASC LIMIT 1) AS contact_name
     FROM units un WHERE un.id = $1`,
    [id]
  );
  return rows[0] || null;
}

// POST /api/admin/companies/:id/location { lat, lng } — placed by hand when the address was not found, or found only roughly
router.post("/companies/:id/location", requireAdmin, async (req, res, next) => {
  try {
    const { lat, lng } = req.body || {};
    if (typeof lat !== "number" || typeof lng !== "number" || !isInIndia(lat, lng)) {
      return res.status(400).json({ error: "Choose a place in India." });
    }
    const { rowCount } = await query(
      `UPDATE units SET lat = $2, lng = $3, geo_precision = 'admin',
              address_check = COALESCE(address_check, '{}'::jsonb) || $4::jsonb
       WHERE id = $1 AND sandbox_id IS NULL`,
      [req.params.id, lat, lng, JSON.stringify({ location: { status: "pass", detail: "Placed on the map by an admin." } })]
    );
    if (rowCount === 0) return res.status(404).json({ error: "Company not found" });
    await refreshChecks(req.params.id);
    await logVerification(req.params.id, "location_set", req.admin.username);

    const { rows } = await query(`${COMPANY_SELECT} WHERE un.id = $1`, [req.params.id]);
    return res.json({ company: toCompany(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/companies/:id/approve
router.post("/companies/:id/approve", requireAdmin, async (req, res, next) => {
  try {
    const unit = await loadForDecision(req.params.id);
    if (!unit) return res.status(404).json({ error: "Company not found" });

    // Without a place on the map a company finds no suppliers and nobody finds it.
    if (unit.lat === null || unit.lng === null) {
      return res.status(409).json({ error: "Set this company's location on the map first.", code: "LOCATION_REQUIRED" });
    }

    const { rowCount } = await query(
      `UPDATE units un SET approval_status = 'approved', decision_reason = NULL, decided_at = NOW(), reapply_after = NULL
       WHERE un.id = $1 AND NOT EXISTS (
         SELECT 1 FROM units other WHERE other.id <> un.id AND other.approval_status = 'approved' AND UPPER(other.reg_number) = UPPER(un.reg_number))`,
      [unit.id]
    );
    if (rowCount === 0) {
      const { rows: same } = await query(
        `SELECT company_name FROM units WHERE id <> $1 AND approval_status = 'approved' AND UPPER(reg_number) = UPPER($2) LIMIT 1`,
        [unit.id, unit.reg_number]
      );
      return res.status(409).json({
        error: `${same[0]?.company_name || "Another company"} is already approved with this registration number. Deny that company first if this one is genuine.`,
        code: "DUPLICATE_REGISTRATION",
      });
    }
    await logVerification(unit.id, "approved", req.admin.username);
    invalidateApprovalCache(unit.id);

    const mail = approvedEmail({ companyName: unit.company_name, contactName: unit.contact_name || "there" });
    sendEmail({ to: unit.email, toName: unit.contact_name, ...mail }); // fire and forget; only logged

    const { rows } = await query(`${COMPANY_SELECT} WHERE un.id = $1`, [unit.id]);
    return res.json({ company: toCompany(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/companies/:id/deny  { reason }
router.post("/companies/:id/deny", requireAdmin, async (req, res, next) => {
  try {
    const reason = String(req.body?.reason || "").trim();
    if (reason.length < 3 || reason.length > 500) {
      return res.status(400).json({ error: "Please give a reason (3 to 500 characters)." });
    }
    const unit = await loadForDecision(req.params.id);
    if (!unit) return res.status(404).json({ error: "Company not found" });

    const canReapply = Number(unit.reapply_count || 0) < MAX_REAPPLICATIONS;
    const reapplyAfter = canReapply ? new Date(Date.now() + REAPPLY_WAIT_DAYS * 86400000) : null;

    await query(
      `UPDATE units SET approval_status = 'denied', decision_reason = $2, decided_at = NOW(), reapply_after = $3 WHERE id = $1`,
      [unit.id, reason, reapplyAfter]
    );
    await logVerification(unit.id, "denied", req.admin.username, reason);
    invalidateApprovalCache(unit.id);
    // The denial is already saved and every route checks it, so a failure here must not hide it from the admin.
    await suspendCompany(unit.id).catch((err) => console.error(`[admin] Could not close everything for ${unit.id}: ${err.message}`));

    const mail = deniedEmail({
      companyName: unit.company_name,
      contactName: unit.contact_name || "there",
      reason,
      reapplyAfter,
    });
    sendEmail({ to: unit.email, toName: unit.contact_name, ...mail });

    const { rows } = await query(`${COMPANY_SELECT} WHERE un.id = $1`, [unit.id]);
    return res.json({ company: toCompany(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

export default router;
