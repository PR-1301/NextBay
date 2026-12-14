import crypto from "node:crypto";
import express from "express";
import { pool, query } from "../db/pool.js";
import { requireAuth, signAuthToken, VALID_UNIT_TYPES } from "../middleware/auth.js";

const router = express.Router();

function formatAuthResponse(row) {
  return {
    user: {
      id: row.user_id,
      unitId: row.unit_id,
      name: row.user_name,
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
  SELECT u.id AS user_id, u.name AS user_name,
         un.id AS unit_id, un.company_name, un.name AS unit_name, un.unit_type,
         un.cluster_id, un.lat, un.lng, un.address, un.phone,
         un.trust_score, un.credits, un.hourly_downtime_cost, un.machines
  FROM users u
  JOIN units un ON un.id = u.unit_id
`;

// POST /api/auth/signup — create company/unit + user (all units can both request and supply)
router.post("/signup", async (req, res, next) => {
  const {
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

  const resolvedCompany = (companyName || unitName || "").trim();
  const resolvedUnit = (unitName || companyName || "").trim();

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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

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
      `INSERT INTO users (id, unit_id, name)
       VALUES ($1, $2, $3)`,
      [userId, unitId, contactName.trim()]
    );

    const { rows } = await client.query(`${AUTH_SELECT} WHERE u.id = $1`, [userId]);

    await client.query("COMMIT");

    const payload = formatAuthResponse(rows[0]);
    const token = signAuthToken({
      id: payload.user.id,
      unit_id: payload.user.unitId,
      name: payload.user.name,
    });

    return res.status(201).json({ token, ...payload });
  } catch (err) {
    await client.query("ROLLBACK");
    return next(err);
  } finally {
    client.release();
  }
});

// POST /api/auth/login — login by unitId, userId, or unitType (quick-switch / demo)
router.post("/login", async (req, res, next) => {
  try {
    const { unitId, userId, unitType, role } = req.body || {};
    const resolvedType = unitType || role;

    if (!unitId && !userId && !resolvedType) {
      return res.status(400).json({ error: "Provide unitId, userId, or unitType" });
    }
    if (resolvedType && !VALID_UNIT_TYPES.includes(resolvedType)) {
      return res
        .status(400)
        .json({ error: `Invalid unitType. Must be one of: ${VALID_UNIT_TYPES.join(", ")}` });
    }

    let sql = AUTH_SELECT;
    const params = [];

    if (userId) {
      sql += " WHERE u.id = $1";
      params.push(userId);
    } else if (unitId) {
      sql += " WHERE u.unit_id = $1";
      params.push(unitId);
    } else {
      sql += " WHERE un.unit_type = $1 ORDER BY u.created_at ASC LIMIT 1";
      params.push(resolvedType);
    }

    const { rows } = await query(sql, params);
    if (rows.length === 0) {
      return res.status(404).json({ error: "No matching user found for that unit" });
    }

    const payload = formatAuthResponse(rows[0]);
    const token = signAuthToken({
      id: payload.user.id,
      unit_id: payload.user.unitId,
      name: payload.user.name,
    });

    return res.json({ token, ...payload });
  } catch (err) {
    return next(err);
  }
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
