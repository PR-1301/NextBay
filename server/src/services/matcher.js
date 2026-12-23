import { env } from "../config/env.js";
import { query } from "../db/pool.js";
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

function compact(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function baseCode(code, category) {
  const c = compact(code);
  if (category === "bearing") return c.replace(/(2rs1?|zz|2z|rs|z)$/, "");
  return c;
}

/** Seal / shield type of a bearing, or "" when the text does not say. */
function bearingVariant(...texts) {
  const t = texts.map((x) => String(x || "").toLowerCase()).join(" ");
  if (/(2rs|\brs\b|\d\s*rs\b|sealed|rubber)/.test(t)) return "sealed";
  if (/(zz|2z|\bz\b|\dz\b|shield)/.test(t)) return "shielded";
  if (/\bopen\b/.test(t)) return "open";
  return "";
}

export function classifyMatchTier(targetKey, candidate, rawQuery = "") {
  const tCatRaw = String(targetKey.category || "").toLowerCase();
  const tCat = tCatRaw === "general" ? "" : compact(tCatRaw);
  const cCatRaw = String(candidate.category || "").toLowerCase();
  const cCat = cCatRaw === "general" ? "" : compact(cCatRaw);

  // A valve is never a belt, whatever their codes look like.
  if (tCat && cCat && tCat !== cCat) return null;

  const category = tCat || cCat;
  const tCode = baseCode(targetKey.code, category);
  const cCode = baseCode(candidate.part_code, category);

  if (tCode && cCode) {
    if (tCode !== cCode) return null;
    if (category === "bearing") {
      const tVar = bearingVariant(targetKey.variant, targetKey.code, rawQuery);
      const cVar = bearingVariant(candidate.variant, candidate.part_code, candidate.cleaned_name);
      if (tVar && cVar && tVar !== cVar) return { tier: 3, tierLabel: "Substitute" };
    }
    const tBrand = String(targetKey.brand || "").toLowerCase();
    const cBrand = String(candidate.brand || "").toLowerCase();
    if (!tBrand || tBrand === "generic" || cBrand === tBrand) return { tier: 1, tierLabel: "Exact" };
    return { tier: 2, tierLabel: "Equivalent" };
  }

  // No usable code in the query: offer same-category stock as a substitute.
  if (!tCode && tCat && tCat === cCat) return { tier: 3, tierLabel: "Substitute" };

  // Uncategorised query: every meaningful word must appear in the listed part.
  if (!tCode && !tCat) {
    const words = String(rawQuery || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    const hay = `${candidate.cleaned_name || ""} ${candidate.raw_text || ""}`.toLowerCase();
    if (words.length > 0 && words.every((w) => hay.includes(w))) return { tier: 3, tierLabel: "Substitute" };
  }
  return null;
}

export async function findMatchesForRequest({ requesterUnitId, rawQuery, partKey }) {
  const norm = partKey || normalizePartDeterministic(rawQuery).partKey;

  const { rows: reqRows } = await query(`SELECT * FROM units WHERE id = $1`, [requesterUnitId]);
  const requesterUnit = reqRows[0] || null;

  // 1. Check requester's own stock first
  const { rows: ownRows } = await query(
    `SELECT * FROM stock_items WHERE unit_id = $1`,
    [requesterUnitId]
  );
  const ownStockMatch =
    ownRows.find((row) => classifyMatchTier(norm, row, rawQuery) !== null) || null;

  // 2. Query nearby shared stock from other units
  const { rows: candidateRows } = await query(
    `SELECT s.*, u.company_name, u.name AS unit_name, u.unit_type, u.lat, u.lng,
            u.address, u.phone, u.trust_score, u.telegram_chat_id
     FROM stock_items s
     JOIN units u ON u.id = s.unit_id
     WHERE s.unit_id <> $1 AND s.shared = TRUE AND u.approval_status = 'approved'`,
    [requesterUnitId]
  );

  const ranked = [];
  for (const row of candidateRows) {
    const match = classifyMatchTier(norm, row, rawQuery);
    if (!match) continue;

    // Anyone farther than the search radius is too far for an emergency pickup.
    const rawKm = haversineKm(requesterUnit?.lat, requesterUnit?.lng, row.lat, row.lng);
    if (rawKm === null || rawKm > env.matchRadiusKm) continue;
    const distanceKm = Number(rawKm.toFixed(2));
    const etaMin = Math.max(5, Math.round(distanceKm * 3 + 4));
    const ageDays = Math.max(
      0,
      Math.floor((Date.now() - new Date(row.updated_at).getTime()) / 86400000)
    );
    const freshnessScore = Math.max(0, 20 - ageDays);
    const tierScore = match.tier === 1 ? 50 : match.tier === 2 ? 35 : 20;
    const distanceScore = Math.max(0, 25 - distanceKm * 3);
    const trustScore = Math.round((row.trust_score || 80) * 0.2);

    const score = Number((tierScore + distanceScore + trustScore + freshnessScore).toFixed(1));

    ranked.push({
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
      tier: match.tier,
      tierLabel: match.tierLabel,
      distanceKm,
      etaMin,
      trustScore: row.trust_score,
      hasTelegram: Boolean(row.telegram_chat_id),
      score,
    });
  }

  ranked.sort((a, b) => b.score - a.score);

  // One entry per unit (its best-scoring stock row), so a holder is listed and alerted once.
  const seenUnits = new Set();
  const holders = ranked.filter((h) => !seenUnits.has(h.unitId) && seenUnits.add(h.unitId));

  return {
    normalizedPartKey: norm,
    ownStockMatch: ownStockMatch
      ? {
          id: ownStockMatch.id,
          cleanedName: ownStockMatch.cleaned_name,
        }
      : null,
    holders,
  };
}
