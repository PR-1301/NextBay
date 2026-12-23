import crypto from "node:crypto";
import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { acceptRequestOffer } from "../services/handoverService.js";
import { cleanText, clampInt } from "../services/input.js";
import { findMatchesForRequest } from "../services/matcher.js";
import { normalizePartDeterministic } from "../services/partNormalizer.js";
import { dispatchWave, WAVE_TIMEOUT_MS } from "../services/waveService.js";

const router = express.Router();

router.use(requireAuth);

async function loadAlerts(requestId) {
  const { rows } = await query(
    `SELECT wa.*, u.company_name, u.name AS unit_name, u.unit_type
     FROM wave_alerts wa
     JOIN units u ON u.id = wa.holder_unit_id
     WHERE wa.request_id = $1
     ORDER BY wa.wave_number ASC, wa.created_at ASC`,
    [requestId]
  );
  return rows;
}

function waveExpiresAt(alerts) {
  const first = alerts.find((a) => a.wave_number === 1);
  if (!first || alerts.some((a) => a.wave_number > 1)) return null;
  return new Date(new Date(first.created_at).getTime() + WAVE_TIMEOUT_MS).toISOString();
}

// POST /api/requests — create line-down request and rank holders
router.post("/", async (req, res, next) => {
  try {
    const { rawQuery, partKey, quantity = 1, machine = "" } = req.body || {};
    const queryText = typeof rawQuery === "string" ? rawQuery.trim() : "";
    if (!queryText) {
      return res.status(400).json({ error: "rawQuery is required" });
    }
    if (queryText.length > 200) {
      return res.status(400).json({ error: "Describe the part in 200 characters or fewer" });
    }

    const { rows: unitRows } = await query(`SELECT unit_type FROM units WHERE id = $1`, [req.auth.unitId]);
    if (unitRows[0]?.unit_type === "dealer") {
      return res.status(403).json({ error: "Dealers cannot raise a line-down request" });
    }

    const matchResult = await findMatchesForRequest({
      requesterUnitId: req.auth.unitId,
      rawQuery: queryText,
      partKey: partKey && typeof partKey === "object" ? partKey : undefined,
    });

    const id = `req-${crypto.randomUUID().slice(0, 8)}`;
    const { rows } = await query(
      `INSERT INTO requests (id, requester_unit_id, machine_name, raw_query, normalized_part_key, quantity, status)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'matched')
       RETURNING *`,
      [
        id,
        req.auth.unitId,
        cleanText(machine, 100),
        queryText,
        JSON.stringify(matchResult.normalizedPartKey),
        clampInt(quantity, 1, 100000),
      ]
    );

    return res.status(201).json({
      request: rows[0],
      ownStockMatch: matchResult.ownStockMatch,
      holders: matchResult.holders,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/requests — list requests for current unit
router.get("/", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM requests WHERE requester_unit_id = $1 ORDER BY started_at DESC`,
      [req.auth.unitId]
    );
    return res.json({ requests: rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/requests/preview?q= — how the server understands a part description
router.get("/preview", (req, res) => {
  return res.json(normalizePartDeterministic(String(req.query.q || "")));
});

// GET /api/requests/active — the unit's open request (if any), so the UI survives a refresh
router.get("/active", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM requests
       WHERE requester_unit_id = $1 AND status IN ('open', 'matched')
       ORDER BY started_at DESC
       LIMIT 1`,
      [req.auth.unitId]
    );
    if (rows.length === 0) return res.json({ request: null });

    const request = rows[0];
    const [match, alerts] = await Promise.all([
      findMatchesForRequest({
        requesterUnitId: req.auth.unitId,
        rawQuery: request.raw_query,
        partKey: request.normalized_part_key,
      }),
      loadAlerts(request.id),
    ]);
    return res.json({
      request,
      ownStockMatch: match.ownStockMatch,
      holders: match.holders,
      alerts,
      waveExpiresAt: waveExpiresAt(alerts),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/requests/:id/cancel — withdraw a request that has no accepted offer yet
router.post("/:id/cancel", async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE requests SET status = 'cancelled'
       WHERE id = $1 AND requester_unit_id = $2 AND status IN ('open', 'matched')
       RETURNING id`,
      [req.params.id, req.auth.unitId]
    );
    if (rows.length === 0) return res.status(409).json({ error: "This request can no longer be cancelled" });
    await query(
      `UPDATE wave_alerts SET status = 'expired'
       WHERE request_id = $1 AND status IN ('sent', 'seen', 'yes', 'partial')`,
      [req.params.id]
    );
    return res.json({ cancelled: true });
  } catch (err) {
    return next(err);
  }
});

// GET /api/requests/:id — get request + wave alerts
router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM requests WHERE id = $1 AND requester_unit_id = $2`,
      [req.params.id, req.auth.unitId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Request not found" });
    }
    const alerts = await loadAlerts(req.params.id);
    return res.json({ request: rows[0], alerts, waveExpiresAt: waveExpiresAt(alerts) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/requests/:id/waves — dispatch urgent wave to top/selected holders
router.post("/:id/waves", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM requests WHERE id = $1 AND requester_unit_id = $2`,
      [req.params.id, req.auth.unitId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Request not found" });
    }

    if (!["open", "matched"].includes(rows[0].status)) {
      return res.status(409).json({ error: `Cannot send alerts for a ${rows[0].status} request` });
    }

    const waveNumber = Number(req.body?.waveNumber) || 1;
    const holderIds = Array.isArray(req.body?.holderIds) ? req.body.holderIds : null;

    const alerts = await dispatchWave({
      requestRow: rows[0],
      waveNumber,
      holderIds,
    });

    return res.status(201).json({
      waveNumber,
      alerts,
      waveExpiresAt: waveExpiresAt(await loadAlerts(req.params.id)),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/requests/:id/accept — accept an offer, reserve stock, create handover & send pickup code via Telegram
router.post("/:id/accept", async (req, res, next) => {
  try {
    const { alertId, holderUnitId, stockId } = req.body || {};
    const result = await acceptRequestOffer({
      requestId: req.params.id,
      requesterUnitId: req.auth.unitId,
      alertId,
      holderUnitId,
      stockId,
    });
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
