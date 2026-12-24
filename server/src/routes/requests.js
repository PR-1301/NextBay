import crypto from "node:crypto";
import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/security.js";
import { readPartPhoto } from "../services/groqService.js";
import { acceptRequestOffer } from "../services/handoverService.js";
import { cleanText, clampInt } from "../services/input.js";
import { identifyRequest, missingQuestion } from "../services/compatibility.js";
import { findMatchesForRequest } from "../services/matcher.js";
import { normalizePartDeterministic } from "../services/partNormalizer.js";
import { readPartWithAi } from "../services/partReader.js";
import { emitUnitEvent } from "../services/eventBus.js";
import { holderRef, publicAlert, publicHolders, REVEALED } from "../services/privacy.js";
import { dispatchWave } from "../services/waveService.js";

const router = express.Router();

router.use(requireAuth);

const ATTR_NAMES = new Set([
  "seal", "sealMaterial", "clearance", "amps", "coilVolts", "coilSupply", "poles", "curve", "range",
  "material", "lips", "output", "contact", "thread", "function", "port", "strands", "construction",
]);

/** Keeps only the fields the matcher knows, as short text or numbers. */
export function cleanPartKey(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const attrs = {};
  for (const [name, value] of Object.entries(input.attrs && typeof input.attrs === "object" ? input.attrs : {})) {
    if (!ATTR_NAMES.has(name)) continue;
    if (typeof value === "number" && Number.isFinite(value)) attrs[name] = value;
    else if (typeof value === "string" && value.trim()) attrs[name] = value.trim().slice(0, 40);
  }
  return {
    category: cleanText(input.category, 40) || "General",
    code: cleanText(input.code, 60),
    dimensions: cleanText(input.dimensions, 60),
    variant: cleanText(input.variant, 60),
    brand: cleanText(input.brand, 40) || "Generic",
    ...(Object.keys(attrs).length ? { attrs } : {}),
  };
}

async function loadAlerts(requestId) {
  const { rows } = await query(
    `SELECT wa.*, u.company_name, u.name AS unit_name, u.unit_type, u.address, u.phone, u.lat, u.lng
     FROM wave_alerts wa
     JOIN units u ON u.id = wa.holder_unit_id
     WHERE wa.request_id = $1
     ORDER BY wa.wave_number ASC, wa.created_at ASC`,
    [requestId]
  );
  return rows;
}

function waveExpiresAt(request, alerts) {
  if (!request.next_wave_at || alerts.some((a) => a.status === "yes")) return null;
  return new Date(request.next_wave_at).toISOString();
}

/** What the asking company gets to see of a match result. */
function matchView(requestId, match, alerts = []) {
  const revealed = new Set(alerts.filter((a) => REVEALED.has(a.status)).map((a) => a.holder_unit_id));
  return {
    ownStockMatch: match.ownStockMatch,
    understood: match.understood,
    question: match.question,
    holders: publicHolders(requestId, match.holders, revealed),
    nearMisses: match.nearMisses,
    farther: match.farther,
    radiusKm: match.radiusKm,
  };
}

// POST /api/requests — create line-down request and rank holders
router.post("/", async (req, res, next) => {
  try {
    const { rawQuery, partKey, quantity = 1, machine = "", usualWaitMin = null } = req.body || {};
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

    let key = cleanPartKey(partKey);
    if (!key?.code) {
      // Only for text the rules cannot read. Without an answer the rules carry on alone.
      const read = await readPartWithAi(queryText);
      if (read) {
        key = {
          ...(key || normalizePartDeterministic(queryText).partKey),
          category: read.category,
          code: read.code,
          attrs: { ...read.attrs, ...(key?.attrs || {}) },
        };
      }
    }
    const matchResult = await findMatchesForRequest({ requesterUnitId: req.auth.unitId, rawQuery: queryText, partKey: key });

    // The company's own estimate, or nothing. We never fill in a number for them.
    const wait = usualWaitMin === null || usualWaitMin === "" ? null : clampInt(usualWaitMin, 1, 60 * 24 * 60);

    const id = `req-${crypto.randomUUID().slice(0, 8)}`;
    const { rows } = await query(
      `INSERT INTO requests (id, requester_unit_id, machine_name, raw_query, normalized_part_key, quantity, status, usual_wait_min, search_radius_km)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'matched', $7, $8)
       RETURNING *`,
      [
        id,
        req.auth.unitId,
        cleanText(machine, 100),
        queryText,
        JSON.stringify(matchResult.normalizedPartKey),
        clampInt(quantity, 1, 100000),
        wait,
        matchResult.radiusKm,
      ]
    );
    if (wait !== null) await query(`UPDATE units SET usual_wait_min = $2 WHERE id = $1`, [req.auth.unitId, wait]);

    return res.status(201).json({ request: rows[0], ...matchView(id, matchResult) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/requests/photo — read the marking on one part. Nothing is saved.
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
router.post("/photo", createRateLimiter({ windowMs: 10 * 60 * 1000, max: 30 }), async (req, res, next) => {
  try {
    const { imageBase64, mimeType = "image/jpeg" } = req.body || {};
    if (typeof imageBase64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(imageBase64)) {
      return res.status(400).json({ error: "Provide a photo of the part" });
    }
    if (!PHOTO_TYPES.includes(mimeType)) {
      return res.status(415).json({ error: "The photo must be a JPG, PNG or WebP image" });
    }
    return res.json(await readPartPhoto({ base64: imageBase64, mimeType }));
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
  const text = String(req.query.q || "").slice(0, 200);
  let attrs = {};
  try {
    attrs = JSON.parse(String(req.query.attrs || "{}"));
  } catch {
    /* answers are optional */
  }
  const { identity } = identifyRequest(text, cleanPartKey({ attrs }));
  return res.json({ ...normalizePartDeterministic(text), understood: identity, question: missingQuestion(identity) });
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
        radiusKm: request.search_radius_km || undefined,
      }),
      loadAlerts(request.id),
    ]);
    return res.json({
      request,
      ...matchView(request.id, match, alerts),
      alerts: alerts.map(publicAlert),
      searchStage: request.search_stage,
      waveExpiresAt: waveExpiresAt(request, alerts),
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
      `UPDATE wave_alerts SET status = 'expired', closed_at = NOW()
       WHERE request_id = $1 AND status IN ('sent', 'seen', 'yes', 'partial')
       RETURNING holder_unit_id`,
      [req.params.id]
    ).then(({ rows: closed }) =>
      closed.forEach((a) => emitUnitEvent(a.holder_unit_id, "alert:incoming", { requestId: req.params.id }))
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
    return res.json({ request: rows[0], alerts: alerts.map(publicAlert), waveExpiresAt: waveExpiresAt(rows[0], alerts) });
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

    const holderIds = Array.isArray(req.body?.holderIds) ? req.body.holderIds.filter((x) => typeof x === "string").slice(0, 50) : null;
    const alerts = await dispatchWave({ requestRow: rows[0], waveNumber: rows[0].wave_count + 1, holderIds });

    const { rows: fresh } = await query(`SELECT * FROM requests WHERE id = $1`, [req.params.id]);
    return res.status(201).json({
      waveNumber: fresh[0].wave_count,
      alerts: alerts.map(publicAlert),
      searchStage: fresh[0].search_stage,
      waveExpiresAt: waveExpiresAt(fresh[0], await loadAlerts(req.params.id)),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/requests/:id/accept — accept an offer, reserve stock, create handover & send pickup code via Telegram
router.post("/:id/accept", async (req, res, next) => {
  try {
    const { alertId, holderUnitId } = req.body || {};
    // The app only knows suppliers by their per-request ref.
    let unitId = null;
    if (holderUnitId) {
      const alerts = await loadAlerts(req.params.id);
      unitId = alerts.find((a) => holderRef(req.params.id, a.holder_unit_id) === holderUnitId)?.holder_unit_id || null;
      if (!unitId) return res.status(404).json({ error: "This supplier was not asked for this request" });
    }
    const result = await acceptRequestOffer({
      requestId: req.params.id,
      requesterUnitId: req.auth.unitId,
      alertId,
      holderUnitId: unitId,
    });
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
