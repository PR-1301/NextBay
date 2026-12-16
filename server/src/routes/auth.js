import crypto from "node:crypto";
import express from "express";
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

const router = express.Router();

function formatAuthResponse(row) {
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
    },
  };
}

const AUTH_SELECT = `
  SELECT u.id AS user_id, u.name AS user_name, u.username, u.password_hash, u.is_demo,
         un.id AS unit_id, un.company_name, un.name AS unit_name, un.unit_type,
         un.cluster_id, un.lat, un.lng, un.address, un.phone,
         un.trust_score, un.credits, un.hourly_downtime_cost, un.machines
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
    address = "",
    phone = "",
    clusterId = "midc-nagpur",
    lat = null,
    lng = null,
    hourlyDowntimeCost = 15000,
    machines = [],
  } = req.body || {};

  const normalizedUsername = String(username || "").trim().toLowerCase();
  const resolvedCompany = (companyName || unitName || "").trim();
  const resolvedUnit = (unitName || companyName || "").trim();

  if (!normalizedUsername || normalizedUsername.length < 3 || !/^[a-z0-9._-]+$/.test(normalizedUsername)) {
    return res.status(400).json({
      error: "username must be at least 3 characters (letters, numbers, ., _, -)",
    });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: "password must be at least 6 characters" });
  }
  if (!resolvedCompany || !contactName) {
    return res.status(400).json({ error: "companyName (or unitName) and contactName are required" });
  }
  if (!VALID_UNIT_TYPES.includes(unitType)) {
    return res
      .status(400)
      .json({ error: `Invalid unitType. Must be one of: ${VALID_UNIT_TYPES.join(", ")}` });
  }

  const unitId = `unit-${crypto.randomUUID().slice(0, 8)}`;
  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const passwordHash = hashPassword(String(password));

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

    await client.query(
      `INSERT INTO units (id, company_name, name, unit_type, cluster_id, lat, lng, address, phone, hourly_downtime_cost, machines)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)`,
      [
        unitId,
        resolvedCompany,
        resolvedUnit,
        unitType,
        clusterId,
        lat,
        lng,
        address,
        phone,
        Number(hourlyDowntimeCost) || 0,
        JSON.stringify(Array.isArray(machines) ? machines : []),
      ]
    );

    await client.query(
      `INSERT INTO users (id, unit_id, name, username, password_hash, is_demo)
       VALUES ($1, $2, $3, $4, $5, FALSE)`,
      [userId, unitId, contactName.trim(), normalizedUsername, passwordHash]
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
    const normalizedUsername = String(username || "").trim().toLowerCase();

    if (!normalizedUsername || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }

    const { rows } = await query(
      `${AUTH_SELECT} WHERE LOWER(u.username) = $1 LIMIT 1`,
      [normalizedUsername]
    );

    const row = rows[0];
    if (!row || !verifyPassword(String(password), row.password_hash)) {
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

// POST /api/auth/demo — explicit demo quick-switch (strictly restricted to seeded is_demo=TRUE accounts)
router.post("/demo", async (req, res, next) => {
  try {
    if (!env.enableDemoAuth) {
      return res.status(403).json({ error: "Demo authentication is disabled" });
    }

    const { unitId, unitType, role } = req.body || {};
    const resolvedType = unitType || role;

    if (!unitId && !resolvedType) {
      return res.status(400).json({ error: "Provide unitId or unitType" });
    }
    if (resolvedType && !VALID_UNIT_TYPES.includes(resolvedType)) {
      return res
        .status(400)
        .json({ error: `Invalid unitType. Must be one of: ${VALID_UNIT_TYPES.join(", ")}` });
    }

    let sql = `${AUTH_SELECT} WHERE u.is_demo = TRUE`;
    const params = [];

    if (unitId) {
      sql += " AND u.unit_id = $1 LIMIT 1";
      params.push(unitId);
    } else {
      sql += " AND un.unit_type = $1 ORDER BY u.created_at ASC LIMIT 1";
      params.push(resolvedType);
    }

    const { rows } = await query(sql, params);
    if (rows.length === 0) {
      return res.status(404).json({ error: "No demo account found for that unit" });
    }

    const payload = formatAuthResponse(rows[0]);
    const token = signAuthToken({
      id: payload.user.id,
      unit_id: payload.user.unitId,
      name: payload.user.name,
    });
    setAuthCookie(res, token);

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

export default router;
