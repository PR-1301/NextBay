import { query } from "../db/pool.js";
import { emitUnitEvent } from "./eventBus.js";
import { holderRef } from "./privacy.js";

// Which statuses an alert may move *from* for each reply.
const ALLOWED_FROM = {
  seen: ["sent"],
  // "no" is included: a supplier who finds the part after all can still say so while the line is down.
  yes: ["sent", "seen", "partial", "no"],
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
  if (input.priceLater === true) out.priceLater = true;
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
       -- Telegram replies do not pass the web access check, so it is repeated here.
       AND EXISTS (SELECT 1 FROM units u WHERE u.id = wa.holder_unit_id AND u.approval_status = 'approved')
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
    holderUnitId: holderRef(alert.request_id, alert.holder_unit_id),
    status: alert.status,
  });
  // The last No does not have to wait for the timer. Loaded here because waveService needs the bot, which needs this file.
  if (status === "no") {
    const { advanceIfNobodyLeft } = await import("./waveService.js");
    await advanceIfNobodyLeft(alert.request_id);
  }
  return alert;
}

/** Adds or changes the terms of an offer the supplier has already made, while the request is still open. */
export async function updateOfferTerms({ alertId, holderUnitId, terms }) {
  const clean = sanitizeOfferedTerms(terms);
  const { rows } = await query(
    `UPDATE wave_alerts wa
     SET offered_terms = COALESCE(wa.offered_terms, '{}'::jsonb) || $1::jsonb
     FROM requests r
     WHERE wa.id = $2 AND wa.holder_unit_id = $3 AND r.id = wa.request_id
       AND r.status IN ('open', 'matched') AND wa.status IN ('yes', 'partial')
     RETURNING wa.*, r.requester_unit_id`,
    [JSON.stringify(clean || {}), alertId, holderUnitId]
  );
  if (rows.length === 0) throw httpError(409, "This request is already closed");
  emitUnitEvent(rows[0].requester_unit_id, "wave:updated", {
    requestId: rows[0].request_id,
    holderUnitId: holderRef(rows[0].request_id, holderUnitId),
    status: rows[0].status,
  });
  return rows[0];
}
