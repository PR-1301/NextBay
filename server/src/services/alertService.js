import { query } from "../db/pool.js";
import { emitUnitEvent } from "./eventBus.js";

// Which statuses an alert may move *from* for each reply.
const ALLOWED_FROM = {
  seen: ["sent"],
  yes: ["sent", "seen", "partial"],
  partial: ["sent", "seen"],
  no: ["sent", "seen", "partial"],
};

export function sanitizeOfferedTerms(input) {
  if (!input || typeof input !== "object") return null;
  const out = {};
  if (input.type === "sell" || input.type === "lend") out.type = input.type;
  const limits = { price: 10_000_000, fallbackPrice: 10_000_000, lendingFee: 10_000_000, returnDays: 365, quantity: 100_000 };
  for (const [key, max] of Object.entries(limits)) {
    if (input[key] === undefined || input[key] === null || input[key] === "") continue;
    const n = Math.round(Number(input[key]));
    if (Number.isFinite(n) && n >= 0) out[key] = Math.min(n, max);
  }
  return Object.keys(out).length ? out : null;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function respondToWaveAlert({ alertId, holderUnitId, status, offeredTerms = null }) {
  if (!Object.hasOwn(ALLOWED_FROM, status)) {
    throw httpError(400, `status must be one of: ${Object.keys(ALLOWED_FROM).join(", ")}`);
  }
  const terms = sanitizeOfferedTerms(offeredTerms);

  const { rows } = await query(
    `UPDATE wave_alerts wa
     SET status = $1,
         offered_terms = COALESCE($2::jsonb, wa.offered_terms),
         responded_at = CASE WHEN $1 = 'seen' THEN wa.responded_at ELSE NOW() END
     FROM requests r
     WHERE wa.id = $3 AND wa.holder_unit_id = $4
       AND r.id = wa.request_id AND r.status IN ('open', 'matched')
       AND wa.status = ANY($5::text[])
     RETURNING wa.*, r.requester_unit_id`,
    [status, terms ? JSON.stringify(terms) : null, alertId, holderUnitId, ALLOWED_FROM[status]]
  );

  if (rows.length === 0) {
    const { rows: existing } = await query(
      `SELECT 1 FROM wave_alerts WHERE id = $1 AND holder_unit_id = $2`,
      [alertId, holderUnitId]
    );
    if (existing.length === 0) throw httpError(404, "Alert not found");
    throw httpError(409, "This alert is closed or was already answered");
  }

  const { requester_unit_id: requesterUnitId, ...alert } = rows[0];
  emitUnitEvent(requesterUnitId, "wave:updated", {
    requestId: alert.request_id,
    alertId: alert.id,
    holderUnitId: alert.holder_unit_id,
    status: alert.status,
    offeredTerms: alert.offered_terms,
  });
  return alert;
}
