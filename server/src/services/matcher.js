import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { compareParts, findLink, identifyRequest, identifyStock, missingQuestion } from "./compatibility.js";
import { HISTORY_SQL, rankSupplier } from "./dispatch.js";
import { normalizePartDeterministic } from "./partNormalizer.js";

/** Straight-line distance in km, or null when either location is unknown. */
export function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => v === null || v === undefined)) {
    return null;
  }
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function compareRow(want, row) {
  const have = identifyStock(row);
  return { have, result: compareParts(want.identity, have.identity, { wantText: want.text, haveText: have.text }) };
}

/** Does this stock row fit the needed part? { tier, tierLabel, reasons } or null. */
export function classifyMatchTier(targetKey, candidate, rawQuery = "") {
  const { result } = compareRow(identifyRequest(rawQuery, targetKey || {}), candidate);
  return result.fits ? { tier: result.tier, tierLabel: result.tierLabel, reasons: result.reasons } : null;
}

const MAX_NEAR_MISSES = 4;

/**
 * @param radiusKm how far to look; escalation widens it
 * @returns internal data with company names. Pass holders through publicHolders() before sending them out.
 */
export async function findMatchesForRequest({ requesterUnitId, rawQuery, partKey, radiusKm = env.matchRadiusKm }) {
  const norm = partKey || normalizePartDeterministic(rawQuery).partKey;
  const want = identifyRequest(rawQuery, norm);

  const { rows: reqRows } = await query(`SELECT * FROM units WHERE id = $1`, [requesterUnitId]);
  const requesterUnit = reqRows[0] || null;

  const [{ rows: ownRows }, { rows: candidateRows }, { rows: links }] = await Promise.all([
    query(`SELECT * FROM stock_items WHERE unit_id = $1`, [requesterUnitId]),
    // sandbox_id keeps demo companies and real companies apart, in both directions.
    query(
      `SELECT s.*, u.company_name, u.name AS unit_name, u.unit_type, u.lat, u.lng,
              u.address, u.phone, u.trust_score, u.telegram_chat_id
       FROM stock_items s
       JOIN units u ON u.id = s.unit_id
       WHERE s.unit_id <> $1 AND s.shared = TRUE AND u.approval_status = 'approved'
         AND u.sandbox_id IS NOT DISTINCT FROM $2`,
      [requesterUnitId, requesterUnit?.sandbox_id ?? null]
    ),
    query(`SELECT * FROM part_links`),
  ]);

  // The company's own shelf first, best fit first.
  const own = ownRows
    .map((row) => ({ row, result: compareRow(want, row).result }))
    .filter((x) => x.result.fits)
    .sort((a, b) => a.result.tier - b.result.tier)[0];

  const fitting = [];
  const nearMisses = new Map();
  let farther = 0;
  for (const row of candidateRows) {
    const { have, result } = compareRow(want, row);
    if (!result.fits && !result.related) continue;
    const km = haversineKm(requesterUnit?.lat, requesterUnit?.lng, row.lat, row.lng);
    if (km === null) continue;
    if (km > radiusKm) {
      if (result.fits) farther += 1;
      continue;
    }
    if (!result.fits) {
      // Shown as "looks right but is not". The part only, never who has it.
      nearMisses.set(row.cleaned_name.toLowerCase(), {
        partListed: row.cleaned_name,
        reasons: result.reasons.filter((r) => r.effect === "reject"),
      });
      continue;
    }
    fitting.push({ row, km, result, link: findLink(links, want.identity, have.identity) });
  }

  const unitIds = [...new Set(fitting.map((f) => f.row.unit_id))];
  const { rows: historyRows } = unitIds.length ? await query(HISTORY_SQL, [unitIds]) : { rows: [] };
  const history = new Map(historyRows.map((h) => [h.unit_id, { alerts: h.alerts, yes: h.yes, withdrawn: h.withdrawn, replyMin: h.reply_min }]));

  const ranked = fitting.map(({ row, km, result, link }) => {
    const ageDays = Math.max(0, Math.floor((Date.now() - new Date(row.updated_at).getTime()) / 86400000));
    const rank = rankSupplier({ km, tier: result.tier, ageDays, history: history.get(row.unit_id), confirmedSwaps: link?.confirmed_count || 0 });
    return {
      stockId: row.id,
      unitId: row.unit_id,
      companyName: row.company_name,
      unitName: row.unit_name,
      unitType: row.unit_type,
      lat: row.lat,
      lng: row.lng,
      address: row.address,
      phone: row.phone,
      partListed: row.cleaned_name,
      partCode: row.part_code,
      unitMeasure: row.unit_measure,
      updatedAt: row.updated_at,
      tier: result.tier,
      tierLabel: result.tierLabel,
      reasons: result.reasons,
      link: link
        ? { condition: link.condition, sourceTitle: link.source_title, sourceUrl: link.source_url, confirmed: link.confirmed_count, notFit: link.not_fit_count }
        : null,
      distanceKm: Number(km.toFixed(2)),
      etaMin: rank.collectMin,
      rank,
      trustScore: row.trust_score,
      hasTelegram: Boolean(row.telegram_chat_id),
    };
  });

  ranked.sort((a, b) => a.rank.expectedMin - b.rank.expectedMin || a.tier - b.tier || a.distanceKm - b.distanceKm);

  // One entry per company: its best listing, so a supplier is listed and alerted once.
  const seenUnits = new Set();
  const holders = ranked.filter((h) => !seenUnits.has(h.unitId) && seenUnits.add(h.unitId));

  return {
    normalizedPartKey: norm,
    understood: want.identity,
    question: missingQuestion(want.identity),
    ownStockMatch: own
      ? { id: own.row.id, cleanedName: own.row.cleaned_name, tierLabel: own.result.tierLabel, reasons: own.result.reasons }
      : null,
    holders,
    nearMisses: [...nearMisses.values()].slice(0, MAX_NEAR_MISSES),
    farther,
    radiusKm,
  };
}
