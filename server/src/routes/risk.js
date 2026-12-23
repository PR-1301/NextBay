import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { cleanText } from "../services/input.js";
import { addCriticalPart, getRisk, MAX_CRITICAL_PARTS } from "../services/riskService.js";
import { cleanPartKey } from "./requests.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/risk — this company's critical parts, who nearby could cover them, and what the area lacks
router.get("/", async (req, res, next) => {
  try {
    return res.json(await getRisk(req.auth.unitId));
  } catch (err) {
    return next(err);
  }
});

// POST /api/risk/parts { name, partKey?, machine? }
router.post("/parts", async (req, res, next) => {
  try {
    const name = cleanText(req.body?.name, 200);
    if (!name) return res.status(400).json({ error: "Name the part" });
    const id = await addCriticalPart({
      unitId: req.auth.unitId, name, partKey: cleanPartKey(req.body?.partKey), machine: cleanText(req.body?.machine, 100),
    });
    if (!id) return res.status(409).json({ error: `You can list up to ${MAX_CRITICAL_PARTS} critical parts` });
    return res.status(201).json({ id });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/risk/parts/:id
router.delete("/parts/:id", async (req, res, next) => {
  try {
    const { rowCount } = await query(`DELETE FROM critical_parts WHERE id = $1 AND unit_id = $2`, [req.params.id, req.auth.unitId]);
    return rowCount ? res.json({ deleted: true }) : res.status(404).json({ error: "Part not found" });
  } catch (err) {
    return next(err);
  }
});

export default router;
