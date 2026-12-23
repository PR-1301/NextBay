import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { respondToWaveAlert } from "../services/alertService.js";
import { classifyMatchTier, haversineKm } from "../services/matcher.js";
import { requesterNameFor } from "../services/privacy.js";
import { ALERT_LANGUAGES, createLinkToken, getBotUsername } from "../services/telegramBot.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/alerts/telegram-link — deep link to connect unit to Telegram Bot
router.get("/telegram-link", async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT telegram_chat_id, alert_language, sandbox_id FROM units WHERE id = $1`, [
      req.auth.unitId,
    ]);
    if (rows[0]?.sandbox_id) {
      // A demo company cannot be linked, so a demo can never message a real person.
      return res.json({ botUsername: null, deepLink: null, linkCommand: null, connected: false, demo: true, language: rows[0].alert_language });
    }
    const username = getBotUsername();
    const token = createLinkToken(req.auth.unitId, rows[0]?.telegram_chat_id);
    const deepLink = username && token ? `https://t.me/${username}?start=${token}` : null;
    res.set("Cache-Control", "no-store");
    return res.json({
      botUsername: username,
      deepLink,
      linkCommand: token ? `/link ${token}` : null,
      connected: Boolean(rows[0]?.telegram_chat_id),
      language: rows[0]?.alert_language || "en",
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/alerts/language — language of this company's Telegram alerts
router.post("/language", async (req, res, next) => {
  try {
    const language = String(req.body?.language || "");
    if (!ALERT_LANGUAGES.includes(language)) {
      return res.status(400).json({ error: `language must be one of: ${ALERT_LANGUAGES.join(", ")}` });
    }
    await query(`UPDATE units SET alert_language = $2 WHERE id = $1`, [req.auth.unitId, language]);
    return res.json({ language });
  } catch (err) {
    return next(err);
  }
});

// GET /api/alerts/incoming — incoming urgent requests for current unit
router.get("/incoming", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT wa.id, wa.request_id, wa.wave_number, wa.status, wa.kind, wa.tier, wa.offered_terms, wa.responded_at, wa.created_at,
              r.raw_query, r.quantity, r.machine_name, r.started_at, r.status AS request_status,
              u.company_name AS requester_company, u.name AS requester_unit, u.unit_type AS requester_type,
              me.unit_type AS holder_type, r.normalized_part_key,
              u.lat AS requester_lat, u.lng AS requester_lng, me.lat AS holder_lat, me.lng AS holder_lng
       FROM wave_alerts wa
       JOIN requests r ON r.id = wa.request_id
       JOIN units u ON u.id = r.requester_unit_id
       JOIN units me ON me.id = wa.holder_unit_id
       WHERE wa.holder_unit_id = $1
         -- Finished requests drop off after a week so the list stays about today.
         AND (r.status NOT IN ('cancelled', 'line_running') OR wa.created_at > NOW() - INTERVAL '7 days')
       ORDER BY wa.created_at DESC`,
      [req.auth.unitId]
    );
    // How far the requester is. Coordinates themselves stay on the server.
    // A factory asked for help sees the other factory's name once it has said Yes. Dealers see it at once.
    const { rows: mine } = rows.length
      ? await query(`SELECT * FROM stock_items WHERE unit_id = $1`, [req.auth.unitId])
      : { rows: [] };
    const alerts = rows.map(({ requester_lat, requester_lng, holder_lat, holder_lng, holder_type, requester_type, normalized_part_key, ...alert }) => {
      const km = haversineKm(holder_lat, holder_lng, requester_lat, requester_lng);
      const name = (companyName) =>
        requesterNameFor({ holderType: holder_type, alertStatus: alert.status, companyName, requesterType: requester_type });
      const best = alert.kind === "ask" ? null : mine
        .map((row) => ({ row, match: classifyMatchTier(normalized_part_key, row, alert.raw_query) }))
        .filter((x) => x.match)
        .sort((a, b) => a.match.tier - b.match.tier)[0];
      return {
        ...alert,
        requester_company: name(alert.requester_company),
        requester_unit: name(alert.requester_unit),
        your_part: best?.row.cleaned_name || null,
        your_tier: best?.match.tierLabel || null,
        reasons: best?.match.reasons || [],
        distance_km: km === null ? null : Number(km.toFixed(1)),
      };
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
