import { query } from "../db/pool.js";
import { closeUnitStreams, emitUnitEvent } from "./eventBus.js";
import { cancelHandover } from "./handoverService.js";
import { holderRef } from "./privacy.js";
import { advanceIfNobodyLeft } from "./waveService.js";

/**
 * Everything a company still has running when its approval is taken away. Nobody should wait for it,
 * drive to it, or be asked on its behalf. Parts that already changed hands and loans are left alone:
 * they are a matter between the two companies. Safe to run again.
 */
export async function suspendCompany(unitId) {
  closeUnitStreams(unitId);

  // Pickups that have not happened. As the supplier, this opens the other company's request again.
  const { rows: pickups } = await query(
    `SELECT h.id FROM handovers h JOIN requests r ON r.id = h.request_id
     WHERE h.status = 'awaiting_pickup' AND (h.winning_holder_id = $1 OR r.requester_unit_id = $1)`,
    [unitId]
  );
  for (const { id } of pickups) {
    // It may have been collected or cancelled a moment ago. The rest must still run.
    await cancelHandover({ handoverId: id, actorUnitId: unitId }).catch((err) =>
      console.warn(`[suspension] Handover ${id} was not cancelled: ${err.message}`)
    );
  }

  // Its own open requests stop asking suppliers.
  const { rows: requests } = await query(
    `UPDATE requests SET status = 'cancelled', next_wave_at = NULL
     WHERE requester_unit_id = $1 AND status IN ('open', 'matched') RETURNING id`,
    [unitId]
  );
  const { rows: closed } = await query(
    `UPDATE wave_alerts SET status = 'expired', closed_at = NOW()
     WHERE request_id = ANY($1::text[]) AND status IN ('sent', 'seen', 'yes', 'partial')
     RETURNING request_id, holder_unit_id`,
    [requests.map((r) => r.id)]
  );
  closed.forEach((a) => emitUnitEvent(a.holder_unit_id, "alert:incoming", { requestId: a.request_id }));

  // Its answers to other companies. "no", not "expired": an expired alert can be opened again later.
  const { rows: answers } = await query(
    `UPDATE wave_alerts wa
     SET status = 'no', closed_at = NOW(), withdrawn_at = CASE WHEN wa.status IN ('yes', 'partial') THEN NOW() ELSE wa.withdrawn_at END
     FROM requests r
     WHERE wa.holder_unit_id = $1 AND r.id = wa.request_id AND r.status IN ('open', 'matched')
       AND wa.status IN ('sent', 'seen', 'yes', 'partial')
     RETURNING wa.id, wa.request_id, r.requester_unit_id`,
    [unitId]
  );
  for (const a of answers) {
    emitUnitEvent(a.requester_unit_id, "wave:updated", {
      requestId: a.request_id, alertId: a.id, holderUnitId: holderRef(a.request_id, unitId), status: "no",
    });
    await advanceIfNobodyLeft(a.request_id);
  }

  return { pickups: pickups.length, requests: requests.length, answers: answers.length };
}
