import crypto from "node:crypto";
import { env } from "../config/env.js";

/**
 * Until a supplier answers Yes or Partial, the company asking sees a supplier without a name:
 * an alias, a rounded distance and a blurred position. Refs are different for every request.
 */

export function holderRef(requestId, unitId) {
  return `h-${crypto.createHmac("sha256", env.jwtSecret).update(`holder|${requestId}|${unitId}`).digest("hex").slice(0, 20)}`;
}

export const REVEALED = new Set(["yes", "partial"]);

/**
 * Rounds to a 1 km grid, then shifts by up to 500 m so companies on one estate do not sit on one dot.
 * The shift is fixed per company: a random one could be averaged away by asking again.
 */
export function blurPosition(lat, lng, unitId) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return { lat: null, lng: null };
  const grid = 0.01;
  const h = crypto.createHmac("sha256", env.jwtSecret).update(`blur|${unitId}`).digest();
  const place = (value, byte) => Number((Math.round(value / grid) * grid + (byte / 255 - 0.5) * grid * 0.9).toFixed(4));
  return { lat: place(lat, h[0]), lng: place(lng, h[1]) };
}

export function roughKm(km) {
  if (km === null || km === undefined) return null;
  if (km < 2) return 2;
  return km < 20 ? Math.round(km) : Math.round(km / 5) * 5;
}

export function trustBand(score) {
  if (score >= 90) return "high";
  return score >= 70 ? "good" : "low";
}

const TYPE_NAMES = { factory: "Factory", dealer: "Dealer", repair_shop: "Repair shop" };

/** Turns matcher output into what the asking company may see. "revealed" holds unit ids that said yes. */
export function publicHolders(requestId, holders, revealed = new Set()) {
  const counters = {};
  return holders.map((h) => {
    const type = TYPE_NAMES[h.unitType] || "Supplier";
    counters[type] = (counters[type] || 0) + 1;
    const alias = `${type} ${String.fromCharCode(64 + Math.min(26, counters[type]))}`;
    const { unitId, stockId: _stock, companyName, unitName, address, phone, lat, lng, trustScore, distanceKm, ...rest } = h;
    const open = revealed.has(unitId);
    return {
      ...rest,
      unitId: holderRef(requestId, unitId),
      alias,
      revealed: open,
      companyName: open ? companyName : alias,
      unitName: open ? unitName : alias,
      address: open ? address : null,
      phone: open ? phone : null,
      ...(open ? { lat, lng } : blurPosition(lat, lng, unitId)),
      approxLocation: !open,
      // Lets the app join this supplier with its own dot on the area map.
      mapKey: Object.values(blurPosition(lat, lng, unitId)).join(","),
      distanceKm: open ? distanceKm : roughKm(distanceKm),
      trustBand: trustBand(trustScore),
    };
  });
}

/** An alert row as the asking company may see it. */
export function publicAlert(row) {
  const open = REVEALED.has(row.status);
  return {
    id: row.id,
    request_id: row.request_id,
    holder_unit_id: holderRef(row.request_id, row.holder_unit_id),
    wave_number: row.wave_number,
    kind: row.kind,
    tier: row.tier,
    status: row.status,
    offered_terms: open ? row.offered_terms : null,
    responded_at: row.responded_at,
    created_at: row.created_at,
    unit_type: row.unit_type,
    company_name: open ? row.company_name : null,
    unit_name: open ? row.unit_name : null,
    ...(open ? { address: row.address, phone: row.phone, lat: row.lat, lng: row.lng } : {}),
  };
}

/** Another factory only learns whose line is down once it has offered to help. */
export function requesterNameFor({ holderType, alertStatus, companyName, requesterType = "factory" }) {
  if (holderType !== "factory" || REVEALED.has(alertStatus)) return companyName;
  return `A nearby ${(TYPE_NAMES[requesterType] || "company").toLowerCase()}`;
}
