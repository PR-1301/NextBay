import crypto from "node:crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { compareParts, identifyRequest, identifyStock, missingQuestion } from "./compatibility.js";
import { haversineKm } from "./matcher.js";
import { blurPosition, roughKm } from "./privacy.js";

/**
 * Spare risk: for each part a company cannot run without, how many others nearby could help today.
 * It counts what companies share now. It does not predict failures.
 */

export const MAX_CRITICAL_PARTS = 40;
/** Below this many companies a count is not shown exactly, so nobody can be singled out. */
const SMALL_GROUP = 3;

/** none = nobody nearby shares it · one = a single supplier · ok = two or more · unclear = the part name is too vague */
export function riskLevel({ onShelf, holders, checkFirst, question }) {
  if (onShelf) return "shelf";
  if (holders >= 2) return "ok";
  if (holders === 1) return "one";
  if (checkFirst > 0 || question) return "unclear";
  return "none";
}

async function loadArea(unitId) {
  const { rows: me } = await query(`SELECT id, lat, lng, sandbox_id FROM units WHERE id = $1`, [unitId]);
  const { rows } = await query(
    `SELECT s.*, u.lat, u.lng, u.unit_type
     FROM stock_items s JOIN units u ON u.id = s.unit_id
     WHERE u.approval_status = 'approved' AND (s.shared = TRUE OR s.unit_id = $1)
       AND u.sandbox_id IS NOT DISTINCT FROM $2`,
    [unitId, me[0]?.sandbox_id ?? null]
  );
  const stock = rows
    .map((row) => ({ row, have: identifyStock(row), km: haversineKm(me[0]?.lat, me[0]?.lng, row.lat, row.lng) }))
    .filter((s) => s.row.unit_id === unitId || (s.km !== null && s.km <= env.matchRadiusKm));
  return { me: me[0], stock };
}

/** Who shares a fitting part. excludeUnitId is the company whose own shelf is reported separately. */
function coverage(want, stock, ownUnitId) {
  const best = new Map();
  let onShelf = false;
  for (const { row, have, km } of stock) {
    const result = compareParts(want.identity, have.identity, { wantText: want.text, haveText: have.text });
    if (!result.fits) continue;
    if (row.unit_id === ownUnitId) {
      if (result.tier <= 2) onShelf = true;
      continue;
    }
    if (!row.shared) continue;
    const seen = best.get(row.unit_id);
    if (!seen || result.tier < seen.tier) best.set(row.unit_id, { unitId: row.unit_id, tier: result.tier, km, lat: row.lat, lng: row.lng, unitType: row.unit_type });
  }
  const all = [...best.values()];
  // "Check first" is not a supplier you can count on.
  const sure = all.filter((h) => h.tier <= 3);
  return {
    onShelf,
    holders: sure.length,
    checkFirst: all.length - sure.length,
    nearestKm: sure.length ? roughKm(Math.min(...sure.map((h) => h.km))) : null,
    points: all.map((h) => ({ ...blurPosition(h.lat, h.lng, h.unitId), tier: h.tier, unitType: h.unitType })),
  };
}

export async function getRisk(unitId) {
  const [{ me, stock }, { rows: mine }] = await Promise.all([
    loadArea(unitId),
    query(`SELECT * FROM critical_parts WHERE unit_id = $1 ORDER BY created_at`, [unitId]),
  ]);

  const parts = mine.map((p) => {
    const want = identifyRequest(p.raw_query, p.part_key || {});
    const question = missingQuestion(want.identity);
    const c = coverage(want, stock, unitId);
    return { id: p.id, name: p.raw_query, machine: p.machine_name, category: want.identity.category, question, ...c, level: riskLevel({ ...c, question }) };
  });

  // What the area as a whole lacks: useful to a dealer deciding what to stock.
  const { rows: area } = await query(
    `SELECT c.raw_query, c.part_key, c.unit_id, u.lat, u.lng
     FROM critical_parts c JOIN units u ON u.id = c.unit_id
     WHERE u.approval_status = 'approved' AND u.sandbox_id IS NOT DISTINCT FROM $1
     ORDER BY c.created_at DESC LIMIT 300`,
    [me?.sandbox_id ?? null]
  );
  const groups = new Map();
  for (const p of area) {
    const km = haversineKm(me?.lat, me?.lng, p.lat, p.lng);
    if (km === null || km > env.matchRadiusKm) continue;
    const want = identifyRequest(p.raw_query, p.part_key || {});
    if (!want.identity.code) continue; // free text could name the company, so it is not shown to others
    const seal = want.identity.attrs.seal || want.identity.attrs.material || "";
    const key = `${want.identity.category}|${want.identity.code}|${seal}`;
    const g = groups.get(key) || { want, units: new Set(), label: [want.identity.code, seal].filter(Boolean).join(", ") };
    g.units.add(p.unit_id);
    groups.set(key, g);
  }
  const gaps = [...groups.values()]
    .map((g) => {
      const c = coverage(g.want, stock, null);
      return {
        part: g.label,
        category: g.want.identity.category,
        companies: g.units.size < SMALL_GROUP ? null : g.units.size,
        holders: c.holders,
      };
    })
    .filter((g) => g.holders < 2)
    .sort((a, b) => a.holders - b.holders || (b.companies || 0) - (a.companies || 0))
    .slice(0, 12);

  return { parts, gaps, radiusKm: env.matchRadiusKm, smallGroup: SMALL_GROUP };
}

export async function addCriticalPart({ unitId, name, partKey, machine }) {
  const id = `crt-${crypto.randomUUID().slice(0, 8)}`;
  const { rows } = await query(
    `INSERT INTO critical_parts (id, unit_id, raw_query, part_key, machine_name)
     SELECT $1::text, $2::text, $3::text, $4::jsonb, $5::text
     WHERE (SELECT COUNT(*) FROM critical_parts WHERE unit_id = $2::text) < ${MAX_CRITICAL_PARTS}
     RETURNING id`,
    [id, unitId, name, partKey ? JSON.stringify(partKey) : null, machine]
  );
  return rows[0]?.id || null;
}
