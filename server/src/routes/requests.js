import crypto from "node:crypto";
import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { emitUnitEvent } from "../services/eventBus.js";
import { acceptRequestOffer } from "../services/handoverService.js";
import { findMatchesForRequest } from "../services/matcher.js";
import { sendWaveAlertToHolder } from "../services/telegramBot.js";

const router = express.Router();
const activeWaveTimers = new Map();

function clearWaveTimer(requestId) {
  if (activeWaveTimers.has(requestId)) {
    clearTimeout(activeWaveTimers.get(requestId));
    activeWaveTimers.delete(requestId);
  }
}

router.use(requireAuth);

async function dispatchWave({ requestRow, waveNumber, holderIds, waveTimeoutMs = 300000 }) {
  const { holders } = await findMatchesForRequest({
    requesterUnitId: requestRow.requester_unit_id,
    rawQuery: requestRow.raw_query,
    partKey: requestRow.normalized_part_key,
  });

  const { rows: reqUnitRows } = await query(`SELECT company_name FROM units WHERE id = $1`, [
    requestRow.requester_unit_id,
  ]);
  const requesterUnitName = reqUnitRows[0]?.company_name || "Nearby Unit";

  // Pick explicit holderIds or top 3-5 unalerted holders
  const { rows: alreadyAlerted } = await query(
    `SELECT holder_unit_id FROM wave_alerts WHERE request_id = $1`,
    [requestRow.id]
  );
  const alertedSet = new Set(alreadyAlerted.map((r) => r.holder_unit_id));

  const targets = holderIds?.length
    ? holders.filter((h) => holderIds.includes(h.unitId))
    : holders.filter((h) => !alertedSet.has(h.unitId)).slice(0, 4);

  const createdAlerts = [];
  for (const holder of targets) {
    const alertId = `alt-${crypto.randomUUID().slice(0, 8)}`;
    const { rows: inserted } = await query(
      `INSERT INTO wave_alerts (id, request_id, holder_unit_id, wave_number, status)
       VALUES ($1, $2, $3, $4, 'sent')
       RETURNING *`,
      [alertId, requestRow.id, holder.unitId, waveNumber]
    );
    createdAlerts.push(inserted[0]);

    const { rows: unitRows } = await query(`SELECT telegram_chat_id FROM units WHERE id = $1`, [
      holder.unitId,
    ]);
    const chatId = unitRows[0]?.telegram_chat_id;
    if (chatId) {
      sendWaveAlertToHolder({
        chatId,
        alertId,
        request: requestRow,
        requesterUnitName,
        holderMatch: holder,
      }).catch((err) => console.warn("[wave] Telegram send failed:", err.message));
    }

    emitUnitEvent(holder.unitId, "alert:incoming", {
      alertId,
      requestId: requestRow.id,
      rawQuery: requestRow.raw_query,
      quantity: requestRow.quantity,
      requesterUnitName,
    });
  }

  emitUnitEvent(requestRow.requester_unit_id, "wave:dispatched", {
    requestId: requestRow.id,
    waveNumber,
    alerts: createdAlerts,
  });

  // Schedule auto-escalation from Wave 1 -> Wave 2 if no 'yes' arrives
  if (waveNumber === 1 && createdAlerts.length > 0) {
    if (activeWaveTimers.has(requestRow.id)) {
      clearTimeout(activeWaveTimers.get(requestRow.id));
    }
    const timer = setTimeout(async () => {
      activeWaveTimers.delete(requestRow.id);
      try {
        const { rows: yesRows } = await query(
          `SELECT 1 FROM wave_alerts WHERE request_id = $1 AND status = 'yes' LIMIT 1`,
          [requestRow.id]
        );
        if (yesRows.length > 0) return;

        await query(
          `UPDATE wave_alerts SET status = 'expired'
           WHERE request_id = $1 AND wave_number = 1 AND status IN ('sent', 'seen')`,
          [requestRow.id]
        );
        await dispatchWave({ requestRow, waveNumber: 2, waveTimeoutMs });
      } catch (err) {
        console.warn("[wave] Escalation error:", err.message);
      }
    }, waveTimeoutMs);
    timer.unref?.();
    activeWaveTimers.set(requestRow.id, timer);
  }

  return createdAlerts;
}

// POST /api/requests — create line-down request and rank holders
router.post("/", async (req, res, next) => {
  try {
    const { rawQuery, partKey, quantity = 1, machine = "" } = req.body || {};
    if (!rawQuery || !String(rawQuery).trim()) {
      return res.status(400).json({ error: "rawQuery is required" });
    }

    const matchResult = await findMatchesForRequest({
      requesterUnitId: req.auth.unitId,
      rawQuery: String(rawQuery).trim(),
      partKey,
    });

    const id = `req-${crypto.randomUUID().slice(0, 8)}`;
    const { rows } = await query(
      `INSERT INTO requests (id, requester_unit_id, machine_name, raw_query, normalized_part_key, quantity, status)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'matched')
       RETURNING *`,
      [
        id,
        req.auth.unitId,
        machine,
        String(rawQuery).trim(),
        JSON.stringify(matchResult.normalizedPartKey),
        Math.max(1, Number.parseInt(quantity, 10) || 1),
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
    const { rows: alerts } = await query(
      `SELECT wa.*, u.company_name, u.name AS unit_name, u.unit_type
       FROM wave_alerts wa
       JOIN units u ON u.id = wa.holder_unit_id
       WHERE wa.request_id = $1
       ORDER BY wa.wave_number ASC, wa.created_at ASC`,
      [req.params.id]
    );
    return res.json({ request: rows[0], alerts });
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

    const waveNumber = Number(req.body?.waveNumber) || 1;
    const holderIds = Array.isArray(req.body?.holderIds) ? req.body.holderIds : null;

    const alerts = await dispatchWave({
      requestRow: rows[0],
      waveNumber,
      holderIds,
    });

    return res.status(201).json({ waveNumber, alerts });
  } catch (err) {
    return next(err);
  }
});

// POST /api/requests/:id/accept — accept an offer, reserve stock, create handover & send pickup code via Telegram
router.post("/:id/accept", async (req, res, next) => {
  try {
    const { alertId, holderUnitId, stockId, quantity, terms } = req.body || {};
    const result = await acceptRequestOffer({
      requestId: req.params.id,
      requesterUnitId: req.auth.unitId,
      alertId,
      holderUnitId,
      stockId,
      quantity,
      terms,
      onAccepted: clearWaveTimer,
    });
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
