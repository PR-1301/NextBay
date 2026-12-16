import crypto from "node:crypto";
import { query } from "../db/pool.js";
import { emitUnitEvent } from "./eventBus.js";
import { findMatchesForRequest } from "./matcher.js";
import { sendWaveAlertToHolder } from "./telegramBot.js";

export const WAVE_TIMEOUT_MS = 5 * 60 * 1000;
const SWEEP_INTERVAL_MS = 20 * 1000;

export async function dispatchWave({ requestRow, waveNumber, holderIds }) {
  const { holders } = await findMatchesForRequest({
    requesterUnitId: requestRow.requester_unit_id,
    rawQuery: requestRow.raw_query,
    partKey: requestRow.normalized_part_key,
  });

  const { rows: reqUnitRows } = await query(`SELECT company_name FROM units WHERE id = $1`, [
    requestRow.requester_unit_id,
  ]);
  const requesterUnitName = reqUnitRows[0]?.company_name || "Nearby Unit";

  const { rows: alreadyAlerted } = await query(
    `SELECT holder_unit_id FROM wave_alerts WHERE request_id = $1`,
    [requestRow.id]
  );
  const alertedSet = new Set(alreadyAlerted.map((r) => r.holder_unit_id));

  const fresh = holders.filter((h) => !alertedSet.has(h.unitId));
  const targets = holderIds?.length
    ? fresh.filter((h) => holderIds.includes(h.unitId))
    : fresh.slice(0, 4);

  const createdAlerts = [];
  for (const holder of targets) {
    const alertId = `alt-${crypto.randomUUID().slice(0, 8)}`;
    // NOT EXISTS covers databases where the unique index could not be created.
    const { rows: inserted } = await query(
      `INSERT INTO wave_alerts (id, request_id, holder_unit_id, wave_number, status)
       SELECT $1::text, $2::text, $3::text, $4::int, 'sent'
       WHERE NOT EXISTS (
         SELECT 1 FROM wave_alerts WHERE request_id = $2::text AND holder_unit_id = $3::text
       )
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [alertId, requestRow.id, holder.unitId, waveNumber]
    );
    if (inserted.length === 0) continue;
    createdAlerts.push(inserted[0]);

    const { rows: unitRows } = await query(`SELECT telegram_chat_id FROM units WHERE id = $1`, [
      holder.unitId,
    ]);
    const chatId = unitRows[0]?.telegram_chat_id;
    if (chatId) {
      sendWaveAlertToHolder({
        chatId,
        alertId,
        request: requestRow,
        requesterUnitName,
        holderMatch: holder,
      }).catch((err) => console.warn("[wave] Telegram send failed:", err.message));
    }

    emitUnitEvent(holder.unitId, "alert:incoming", {
      alertId,
      requestId: requestRow.id,
      rawQuery: requestRow.raw_query,
      quantity: requestRow.quantity,
      requesterUnitName,
    });
  }

  emitUnitEvent(requestRow.requester_unit_id, "wave:dispatched", {
    requestId: requestRow.id,
    waveNumber,
    alerts: createdAlerts,
  });

  return createdAlerts;
}

// Requests for which wave 2 found nobody new; no point re-checking them every sweep.
const exhausted = new Set();

/**
 * Sends wave 2 for requests whose wave 1 has gone unanswered. State lives in the database,
 * so escalation survives a server restart. Requests older than an hour are left alone.
 */
export async function escalateDueWaves() {
  const { rows } = await query(
    `SELECT r.*
     FROM requests r
     JOIN wave_alerts wa ON wa.request_id = r.id
     WHERE r.status IN ('open', 'matched')
     GROUP BY r.id
     HAVING MAX(wa.wave_number) = 1
        AND MIN(wa.created_at) <= NOW() - ($1::int * INTERVAL '1 millisecond')
        AND MIN(wa.created_at) > NOW() - INTERVAL '1 hour'
        AND COUNT(*) FILTER (WHERE wa.status = 'yes') = 0`,
    [WAVE_TIMEOUT_MS]
  );
  for (const requestRow of rows) {
    if (exhausted.has(requestRow.id)) continue;
    const created = await dispatchWave({ requestRow, waveNumber: 2 });
    if (created.length === 0) exhausted.add(requestRow.id);
  }
}

let timer = null;
export function startWaveScheduler() {
  if (timer) return;
  let running = false;
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await escalateDueWaves();
    } catch (err) {
      console.warn("[wave] Escalation sweep failed:", err.message);
    } finally {
      running = false;
    }
  }, SWEEP_INTERVAL_MS);
  timer.unref?.();
}
