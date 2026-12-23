import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { respondToWaveAlert } from "../services/alertService.js";
import { haversineKm } from "../services/matcher.js";
import { createLinkToken, getBotUsername } from "../services/telegramBot.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/alerts/telegram-link — deep link to connect unit to Telegram Bot
router.get("/telegram-link", async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT telegram_chat_id FROM units WHERE id = $1`, [
      req.auth.unitId,
    ]);
    const username = getBotUsername();
    const token = createLinkToken(req.auth.unitId, rows[0]?.telegram_chat_id);
    const deepLink = username && token ? `https://t.me/${username}?start=${token}` : null;
    res.set("Cache-Control", "no-store");
    return res.json({
      botUsername: username,
      deepLink,
      linkCommand: token ? `/link ${token}` : null,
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
              r.raw_query, r.quantity, r.machine_name, r.started_at, r.status AS request_status,
              u.id AS requester_unit_id, u.company_name AS requester_company, u.name AS requester_unit,
              u.lat AS requester_lat, u.lng AS requester_lng, me.lat AS holder_lat, me.lng AS holder_lng
       FROM wave_alerts wa
       JOIN requests r ON r.id = wa.request_id
       JOIN units u ON u.id = r.requester_unit_id
       JOIN units me ON me.id = wa.holder_unit_id
       WHERE wa.holder_unit_id = $1
       ORDER BY wa.created_at DESC`,
      [req.auth.unitId]
    );
    // How far the requester is. Coordinates themselves stay on the server.
    const alerts = rows.map(({ requester_lat, requester_lng, holder_lat, holder_lng, ...alert }) => {
      const km = haversineKm(holder_lat, holder_lng, requester_lat, requester_lng);
      return { ...alert, distance_km: km === null ? null : Number(km.toFixed(1)) };
    });
    return res.json({ alerts });
  } catch (err) {
    return next(err);
  }
});

// POST /api/alerts/:id/respond — respond yes | partial | no | seen
router.post("/:id/respond", async (req, res, next) => {
  try {
    const { status, offeredTerms = null } = req.body || {};
    const alert = await respondToWaveAlert({
      alertId: req.params.id,
      holderUnitId: req.auth.unitId,
      status,
      offeredTerms,
    });
    return res.json({ alert });
  } catch (err) {
    return next(err);
  }
});

export default router;
