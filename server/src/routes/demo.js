import express from "express";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { requireAuth, setAuthCookie, signAuthToken } from "../middleware/auth.js";
import { cleanText } from "../services/input.js";
import { haversineKm } from "../services/matcher.js";
import { createSandbox, sandboxOf } from "../services/demoService.js";
import { AUTH_SELECT, formatAuthResponse } from "./auth.js";

const router = express.Router();

router.use((_req, res, next) => (env.enableDemoAuth ? next() : res.status(403).json({ error: "The demo is switched off on this server" })));

async function signIn(res, userId) {
  const { rows } = await query(`${AUTH_SELECT} WHERE u.id = $1 AND u.is_demo = TRUE`, [userId]);
  const payload = formatAuthResponse(rows[0]);
  setAuthCookie(res, signAuthToken({ id: payload.user.id, unit_id: payload.user.unitId, name: payload.user.name }, `${env.demoHours}h`));
  return payload;
}

// POST /api/demo/start { signInAs?: "factory" | "dealer" } — a private set of sample companies.
// Without signInAs the sessions are returned for the split screen and no cookie is set.
router.post("/start", async (req, res, next) => {
  try {
    const sandbox = await createSandbox();
    const role = req.body?.signInAs;
    if (role === undefined) {
      return res.status(201).json({
        expiresAt: sandbox.expiresAt,
        companies: sandbox.companies.map(({ key, name, unitType, token }) => ({ key, name, unitType, token })),
      });
    }
    const company = sandbox.companies.find((c) => c.key === role);
    if (!company) return res.status(400).json({ error: "Unknown demo company" });
    return res.status(201).json(await signIn(res, company.userId));
  } catch (err) {
    return next(err);
  }
});

// Everything below only works for a demo company.
router.use(requireAuth, async (req, res, next) => {
  try {
    req.sandboxId = await sandboxOf(req.auth.unitId);
    return req.sandboxId ? next() : res.status(403).json({ error: "Only available in the demo" });
  } catch (err) {
    return next(err);
  }
});

// POST /api/demo/switch { to: "factory" | "dealer" } — sign in as another company of the same demo
router.post("/switch", async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT u.id FROM users u JOIN units un ON un.id = u.unit_id WHERE un.id = $1 AND un.sandbox_id = $2`, [
      `${req.sandboxId}-${cleanText(req.body?.to, 20)}`, req.sandboxId,
    ]);
    if (!rows[0]) return res.status(404).json({ error: "Unknown demo company" });
    return res.json(await signIn(res, rows[0].id));
  } catch (err) {
    return next(err);
  }
});

// GET /api/demo/plain-search?q= — what an ordinary text search over the same stock lists would find
router.get("/plain-search", async (req, res, next) => {
  try {
    const words = cleanText(req.query.q, 200).split(/\s+/).filter(Boolean).slice(0, 12);
    if (!words.length) return res.json({ rows: [] });
    const { rows } = await query(
      `SELECT s.raw_text AS name, u.lat, u.lng, me.lat AS my_lat, me.lng AS my_lng
       FROM stock_items s JOIN units u ON u.id = s.unit_id JOIN units me ON me.id = $2
       WHERE u.sandbox_id = $1 AND s.shared AND u.id <> $2 AND s.raw_text ILIKE ALL($3::text[]) ORDER BY s.raw_text`,
      [req.sandboxId, req.auth.unitId, words.map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`)]
    );
    // Same radius as the real search, so the comparison is fair.
    const near = rows.filter((r) => haversineKm(r.my_lat, r.my_lng, r.lat, r.lng) <= env.matchRadiusKm);
    return res.json({ rows: near.map((r) => r.name) });
  } catch (err) {
    return next(err);
  }
});

export default router;
