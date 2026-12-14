import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { emitUnitEvent } from "../services/eventBus.js";
import { getBotUsername } from "../services/telegramBot.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/alerts/telegram-link — deep link to connect unit to Telegram Bot
router.get("/telegram-link", async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT telegram_chat_id FROM units WHERE id = $1`, [
      req.auth.unitId,
    ]);
    const username = getBotUsername();
    const deepLink = username ? `https://t.me/${username}?start=${req.auth.unitId}` : null;
    return res.json({
      botUsername: username,
      deepLink,
      connected: Boolean(rows[0]?.telegram_chat_id),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/alerts/incoming — incoming urgent requests for current unit
router.get("/incoming", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT wa.id, wa.request_id, wa.wave_number, wa.status, wa.offered_terms, wa.responded_at, wa.created_at,
              r.raw_query, r.quantity, r.machine_name, r.started_at,
              u.id AS requester_unit_id, u.company_name AS requester_company, u.name AS requester_unit
       FROM wave_alerts wa
       JOIN requests r ON r.id = wa.request_id
       JOIN units u ON u.id = r.requester_unit_id
       WHERE wa.holder_unit_id = $1
       ORDER BY wa.created_at DESC`,
      [req.auth.unitId]
    );
    return res.json({ alerts: rows });
  } catch (err) {
    return next(err);
  }
});

// POST /api/alerts/:id/respond — respond yes | partial | no | seen
router.post("/:id/respond", async (req, res, next) => {
  try {
    const { status, offeredTerms = null } = req.body || {};
    const valid = ["seen", "yes", "partial", "no"];
    if (!valid.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${valid.join(", ")}` });
    }

    const { rows } = await query(
      `UPDATE wave_alerts
       SET status = $1,
           offered_terms = COALESCE($2::jsonb, offered_terms),
           responded_at = CASE WHEN $1 IN ('yes', 'partial', 'no') THEN NOW() ELSE responded_at END
       WHERE id = $3 AND holder_unit_id = $4
       RETURNING *`,
      [status, offeredTerms ? JSON.stringify(offeredTerms) : null, req.params.id, req.auth.unitId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Alert not found" });
    }

    const alert = rows[0];
    const { rows: reqRows } = await query(
      `SELECT requester_unit_id FROM requests WHERE id = $1`,
      [alert.request_id]
    );

    if (reqRows[0]?.requester_unit_id) {
      emitUnitEvent(reqRows[0].requester_unit_id, "wave:updated", {
        requestId: alert.request_id,
        alertId: alert.id,
        holderUnitId: alert.holder_unit_id,
        status: alert.status,
        offeredTerms: alert.offered_terms,
      });
    }

    return res.json({ alert });
  } catch (err) {
    return next(err);
  }
});

export default router;
