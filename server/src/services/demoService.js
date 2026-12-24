import crypto from "node:crypto";
import { env } from "../config/env.js";
import { pool, query } from "../db/pool.js";
import { signAuthToken } from "../middleware/auth.js";
import { normalizePartDeterministic } from "./partNormalizer.js";

/**
 * A private set of sample companies for one visitor. Every row belongs to a company whose id starts
 * with "sbx-", real companies never match them, and they are never linked to Telegram.
 * The app code is the real one: only the companies are made up.
 */

export const SANDBOX_PREFIX = "sbx-";
const MAX_SANDBOXES = 400;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

const BASE = { lat: 21.1102, lng: 78.9939 };

/** [key, company, contact, type, km north, km east, trust, stock] */
const COMPANIES = [
  {
    key: "factory", company: "Bharat Gears (sample)", contact: "Maintenance desk", type: "factory", north: 0, east: 0, trust: 92,
    hourlyCost: 18000, machines: ["Conveyor Drive 1", "Lathe Line 2", "CNC Milling #4"], credits: 420,
    stock: [["SKF 6308 ZZ bearing", 4], ["Fenner B-56 V-belt", 6], ["Schneider LC1D18M7 contactor 230V AC", 2]],
    critical: [["6205-2RS bearing", "Conveyor Drive 1"], ["LC1D25 contactor 230V AC coil", "Lathe Line 2"], ["B-56 V-belt", "Lathe Line 2"], ["Oil seal 35x52x7 NBR", "CNC Milling #4"]],
  },
  {
    key: "dealer", company: "Shree Ganesh Bearings (sample)", contact: "Counter", type: "dealer", north: -1.2, east: 2.4, trust: 96, credits: 680,
    stock: [["SKF 6205-2RS1 deep groove bearing", 12], ["SKF 6206-2RS1 deep groove bearing", 8], ["Oil seal 25x40x7 NBR", 20], ["Fenner B-56 V-belt", 10]],
    history: { asked: 9, yes: 8, minutes: 3 },
  },
  {
    key: "factory2", company: "Apex Precision (sample)", contact: "Stores", type: "factory", north: 0.8, east: -0.9, trust: 88, credits: 340, hourlyCost: 15000,
    machines: ["VMC Milling #2"],
    stock: [["FAG 6205-2Z bearing", 3], ["Siemens 3RT2026-1AP00 contactor 230V AC", 1]],
    critical: [["6205-2RS bearing", "VMC Milling #2"]],
    history: { asked: 6, yes: 2, minutes: 14 },
  },
  {
    key: "repair", company: "Mahalaxmi Motor Repair (sample)", contact: "Workshop", type: "repair_shop", north: 2.1, east: 1.6, trust: 84, credits: 210,
    stock: [["6205 bearing", 5]],
    history: { asked: 4, yes: 2, minutes: 9 },
  },
  {
    key: "electric", company: "Vidarbha Electricals (sample)", contact: "Counter", type: "dealer", north: 3.4, east: -2.2, trust: 91, credits: 510,
    stock: [["Schneider LC1D25BD contactor 24V DC coil", 4], ["Omron E2E proximity sensor M12 PNP NO", 6]],
    history: { asked: 7, yes: 5, minutes: 5 },
  },
  {
    key: "far", company: "Wardha Bearing House (sample)", contact: "Counter", type: "dealer", north: -38, east: -52, trust: 90, credits: 150,
    stock: [["NTN 6205LLU bearing", 6], ["Schneider LC1D25P7 contactor 230V AC", 3]],
    history: { asked: 5, yes: 4, minutes: 4 },
  },
];

const kmToLat = (km) => km / 111;
const kmToLng = (km) => km / (111 * Math.cos((BASE.lat * Math.PI) / 180));

export async function cleanupSandboxes(hours = env.demoHours) {
  // Both conditions must hold. A real company has neither, and the seeded demo has a different sandbox id.
  const { rowCount } = await query(
    `DELETE FROM units WHERE id LIKE 'sbx-%' AND sandbox_id LIKE 'sbx-%' AND created_at < NOW() - ($1 * INTERVAL '1 hour')`,
    [hours]
  );
  return rowCount;
}

let timer = null;
export function startDemoCleanup() {
  if (timer) return;
  const run = () => cleanupSandboxes().catch((err) => console.warn("[demo] Cleanup failed:", err.message));
  timer = setInterval(run, CLEANUP_INTERVAL_MS);
  timer.unref?.();
  run();
}

/** Creates the companies and returns one session per company. */
export async function createSandbox() {
  await cleanupSandboxes();
  const { rows: count } = await query(`SELECT COUNT(DISTINCT sandbox_id)::int AS n FROM units WHERE sandbox_id LIKE 'sbx-%'`);
  if (count[0].n >= MAX_SANDBOXES) {
    const err = new Error("The demo is busy right now. Please try again in a little while.");
    err.status = 503;
    throw err;
  }

  const sandboxId = `${SANDBOX_PREFIX}${crypto.randomBytes(9).toString("hex")}`;
  const unitId = (key) => `${sandboxId}-${key}`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const c of COMPANIES) {
      await client.query(
        `INSERT INTO units (id, company_name, name, unit_type, cluster_id, lat, lng, address, phone, trust_score, credits, hourly_downtime_cost, machines, approval_status, sandbox_id)
         VALUES ($1, $2, $2, $3, 'demo-estate', $4, $5, 'Sample address, Industrial Estate', '+91 00000 00000', $6, $7, $8, $9::jsonb, 'approved', $10)`,
        [
          unitId(c.key), c.company, c.type, BASE.lat + kmToLat(c.north), BASE.lng + kmToLng(c.east),
          c.trust, c.credits, c.hourlyCost || 0, JSON.stringify(c.machines || []), sandboxId,
        ]
      );
      await client.query(`INSERT INTO users (id, unit_id, name, is_demo) VALUES ($1, $2, $3, TRUE)`, [`${unitId(c.key)}-user`, unitId(c.key), c.contact]);
      for (const [i, [text, quantity]] of c.stock.entries()) {
        const { cleanedName, partKey: k } = normalizePartDeterministic(text);
        await client.query(
          `INSERT INTO stock_items (id, unit_id, raw_text, cleaned_name, category, part_code, dimensions, variant, brand, quantity, shared, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE, NOW() - ($11 * INTERVAL '1 day'))`,
          [`${unitId(c.key)}-stk${i}`, unitId(c.key), text, cleanedName, k.category, k.code, k.dimensions, k.variant, k.brand, quantity, 2 + i * 3]
        );
      }
      for (const [i, [name, machine]] of (c.critical || []).entries()) {
        await client.query(
          `INSERT INTO critical_parts (id, unit_id, raw_query, machine_name) VALUES ($1, $2, $3, $4)`,
          [`${unitId(c.key)}-crt${i}`, unitId(c.key), name, machine]
        );
      }
    }

    // Sample reply history, so the ranking has something to rank by. The requests are closed and cancelled,
    // so they never count as solved breakdowns.
    const asked = Math.max(...COMPANIES.map((c) => c.history?.asked || 0));
    for (let n = 0; n < asked; n += 1) {
      const requestId = `${sandboxId}-past${n}`;
      await client.query(
        `INSERT INTO requests (id, requester_unit_id, raw_query, status, started_at) VALUES ($1, $2, 'Sample past request', 'cancelled', NOW() - ($3 * INTERVAL '1 day'))`,
        [requestId, unitId("factory"), 8 + n * 4]
      );
      for (const c of COMPANIES) {
        if (!c.history || n >= c.history.asked) continue;
        await client.query(
          `INSERT INTO wave_alerts (id, request_id, holder_unit_id, status, created_at, responded_at, closed_at)
           VALUES ($1, $2, $3, $4, NOW() - ($5 * INTERVAL '1 day'), NOW() - ($5 * INTERVAL '1 day') + ($6 * INTERVAL '1 minute'), NOW() - ($5 * INTERVAL '1 day') + INTERVAL '1 hour')`,
          [`${requestId}-${c.key}`, requestId, unitId(c.key), n < c.history.yes ? "yes" : "no", 8 + n * 4, c.history.minutes]
        );
      }
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  return {
    sandboxId,
    expiresAt: new Date(Date.now() + env.demoHours * 3600_000).toISOString(),
    companies: COMPANIES.map((c) => ({
      key: c.key, name: c.company, unitType: c.type, unitId: unitId(c.key), userId: `${unitId(c.key)}-user`,
      token: signAuthToken({ id: `${unitId(c.key)}-user`, unit_id: unitId(c.key), name: c.contact }, `${env.demoHours}h`),
    })),
  };
}

/** The sandbox a company belongs to, or null for a real company. */
export async function sandboxOf(unitId) {
  const { rows } = await query(`SELECT sandbox_id FROM units WHERE id = $1`, [unitId]);
  const id = rows[0]?.sandbox_id;
  return id?.startsWith(SANDBOX_PREFIX) ? id : null;
}
