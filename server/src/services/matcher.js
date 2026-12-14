import { query } from "../db/pool.js";
import { normalizePartDeterministic } from "./partNormalizer.js";

function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => v === null || v === undefined)) {
    return 2.5; // fallback cluster distance when coordinates are unset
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

function classifyMatchTier(targetKey, candidate) {
  const tCode = (targetKey.code || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const cCode = (candidate.part_code || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const tCat = (targetKey.category || "").toLowerCase();
  const cCat = (candidate.category || "").toLowerCase();
  const tBrand = (targetKey.brand || "").toLowerCase();
  const cBrand = (candidate.brand || "").toLowerCase();

  const codeExact = tCode && cCode && (cCode === tCode || cCode.includes(tCode) || tCode.includes(cCode));

  if (codeExact && (tBrand === "generic" || !tBrand || cBrand === tBrand)) {
    return { tier: 1, tierLabel: "Exact" };
  }
  if (codeExact) {
    return { tier: 2, tierLabel: "Equivalent" };
  }
  if (tCat && tCat !== "general" && cCat === tCat) {
    return { tier: 3, tierLabel: "Substitute" };
  }
  return null;
}

export async function findMatchesForRequest({ requesterUnitId, rawQuery, partKey }) {
  const norm = partKey || normalizePartDeterministic(rawQuery).partKey;

  const { rows: reqRows } = await query(`SELECT * FROM units WHERE id = $1`, [requesterUnitId]);
  const requesterUnit = reqRows[0] || null;

  // 1. Check requester's own stock first
  const { rows: ownRows } = await query(
    `SELECT * FROM stock_items WHERE unit_id = $1 AND quantity > 0`,
    [requesterUnitId]
  );
  const ownStockMatch =
    ownRows.find((row) => classifyMatchTier(norm, row) !== null) || null;

  // 2. Query nearby shared stock from other units
  const { rows: candidateRows } = await query(
    `SELECT s.*, u.company_name, u.name AS unit_name, u.unit_type, u.lat, u.lng,
            u.address, u.phone, u.trust_score, u.telegram_chat_id
     FROM stock_items s
     JOIN units u ON u.id = s.unit_id
     WHERE s.unit_id <> $1 AND s.shared = TRUE AND s.quantity > 0`,
    [requesterUnitId]
  );

  const ranked = [];
  for (const row of candidateRows) {
    const match = classifyMatchTier(norm, row);
    if (!match) continue;

    const distanceKm = Number(
      haversineKm(requesterUnit?.lat, requesterUnit?.lng, row.lat, row.lng).toFixed(2)
    );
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
      quantityAvailable: row.quantity,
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

  return {
    normalizedPartKey: norm,
    ownStockMatch: ownStockMatch
      ? {
          id: ownStockMatch.id,
          cleanedName: ownStockMatch.cleaned_name,
          quantity: ownStockMatch.quantity,
          unit: ownStockMatch.unit_measure,
        }
      : null,
    holders: ranked,
  };
}
