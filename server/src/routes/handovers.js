import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import {
  cancelHandover,
  completeHandover,
  regeneratePickupCode,
  sanitizeHandover,
  verifyHandoverCode,
} from "../services/handoverService.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/handovers — list handovers where current unit is requester or winning holder
router.get("/", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT h.*, r.requester_unit_id, r.raw_query,
              s.cleaned_name AS part_name,
              req_u.company_name AS requester_company_name, req_u.name AS requester_unit_name, req_u.phone AS requester_phone,
              hld_u.company_name AS holder_company_name, hld_u.name AS holder_unit_name, hld_u.address AS holder_address,
              hld_u.phone AS holder_phone, hld_u.lat AS holder_lat, hld_u.lng AS holder_lng
       FROM handovers h
       JOIN requests r ON r.id = h.request_id
       JOIN units req_u ON req_u.id = r.requester_unit_id
       JOIN units hld_u ON hld_u.id = h.winning_holder_id
       LEFT JOIN stock_items s ON s.id = h.stock_item_id
       WHERE r.requester_unit_id = $1 OR h.winning_holder_id = $1
       ORDER BY h.created_at DESC`,
      [req.auth.unitId]
    );
    return res.json({ handovers: rows.map(sanitizeHandover) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/handovers/:id — fetch single handover
router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT h.*, r.requester_unit_id, r.raw_query,
              s.cleaned_name AS part_name,
              req_u.company_name AS requester_company_name, req_u.name AS requester_unit_name, req_u.phone AS requester_phone,
              hld_u.company_name AS holder_company_name, hld_u.name AS holder_unit_name, hld_u.address AS holder_address,
              hld_u.phone AS holder_phone, hld_u.lat AS holder_lat, hld_u.lng AS holder_lng
       FROM handovers h
       JOIN requests r ON r.id = h.request_id
       JOIN units req_u ON req_u.id = r.requester_unit_id
       JOIN units hld_u ON hld_u.id = h.winning_holder_id
       LEFT JOIN stock_items s ON s.id = h.stock_item_id
       WHERE h.id = $1 AND (r.requester_unit_id = $2 OR h.winning_holder_id = $2)`,
      [req.params.id, req.auth.unitId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Handover not found" });
    }
    return res.json({ handover: sanitizeHandover(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/handovers/:id/verify — verify 4-digit pickup code (rate-limited to 3 wrong attempts)
router.post("/:id/verify", async (req, res, next) => {
  try {
    const code = req.body?.code ?? req.body?.pickupCode;
    const outcome = await verifyHandoverCode({
      handoverId: req.params.id,
      actorUnitId: req.auth.unitId,
      code,
    });

    if (!outcome.ok) {
      return res.status(outcome.statusCode).json({
        ok: false,
        locked: outcome.locked,
        attempts: outcome.attempts,
        remainingAttempts: outcome.remainingAttempts,
        error: outcome.error,
      });
    }

    return res.json({
      ok: true,
      handover: outcome.handover,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/handovers/:id/complete — mark line running, compute downtime & cost saved, create loan
router.post("/:id/complete", async (req, res, next) => {
  try {
    const solvedByPart = req.body?.solvedByPart !== false;
    const result = await completeHandover({
      handoverId: req.params.id,
      actorUnitId: req.auth.unitId,
      solvedByPart,
      partFit: req.body?.partFit === "no" ? "no" : null,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

// POST /api/handovers/:id/code — requester-only: issue a new pickup code
router.post("/:id/code", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await regeneratePickupCode({ handoverId: req.params.id, actorUnitId: req.auth.unitId }));
  } catch (err) {
    return next(err);
  }
});

// POST /api/handovers/:id/cancel — call off before pickup, releasing reserved stock
router.post("/:id/cancel", async (req, res, next) => {
  try {
    return res.json(await cancelHandover({ handoverId: req.params.id, actorUnitId: req.auth.unitId }));
  } catch (err) {
    return next(err);
  }
});

export default router;
