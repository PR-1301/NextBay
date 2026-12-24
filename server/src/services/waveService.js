import crypto from "node:crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { identifyRequest } from "./compatibility.js";
import { emitUnitEvent } from "./eventBus.js";
import { findMatchesForRequest, haversineKm } from "./matcher.js";
import { holderRef, publicAlert, requesterNameFor } from "./privacy.js";
import { sendNoSupplierLeft, sendWaveAlertToHolder } from "./telegramBot.js";

export const WAVE_TIMEOUT_MS = 5 * 60 * 1000;
export const WAVE_SIZE = 4;
const ASK_SIZE = 6;
const SWEEP_INTERVAL_MS = 20 * 1000;
/** A request left open this long is not woken up again by the timer. */
const MAX_AGE_HOURS = 12;

/** How far to look, step by step: the normal radius first, then wider. */
export function radiusSteps(base = env.matchRadiusKm) {
  return [base, ...[100, 200].filter((km) => km > base)];
}

const nextWaveSql = `NOW() + (${WAVE_TIMEOUT_MS} * INTERVAL '1 millisecond')`;

/** Inserts one alert per company and notifies it. Companies already alerted are skipped. */
async function sendAlerts({ requestRow, waveNumber, targets, kind }) {
  const { rows: reqUnits } = await query(`SELECT company_name, unit_type FROM units WHERE id = $1`, [requestRow.requester_unit_id]);
  const requester = reqUnits[0] || { company_name: "Nearby company", unit_type: "factory" };
  const created = [];

  for (const holder of targets) {
    const alertId = `alt-${crypto.randomUUID().slice(0, 8)}`;
    // NOT EXISTS covers databases where the unique index could not be created.
    // The status check stops an alert going out for a request that was just closed.
    const { rows: inserted } = await query(
      `INSERT INTO wave_alerts (id, request_id, holder_unit_id, wave_number, status, kind, tier)
       SELECT $1::text, $2::text, $3::text, $4::int, 'sent', $5::text, $6::int
       WHERE NOT EXISTS (
         SELECT 1 FROM wave_alerts WHERE request_id = $2::text AND holder_unit_id = $3::text
       ) AND EXISTS (SELECT 1 FROM requests WHERE id = $2::text AND status IN ('open', 'matched'))
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [alertId, requestRow.id, holder.unitId, waveNumber, kind, holder.tier ?? null]
    );
    if (inserted.length === 0) continue;
    created.push(inserted[0]);

    const { rows: unitRows } = await query(
      `SELECT telegram_chat_id, alert_language, unit_type, sandbox_id FROM units WHERE id = $1`,
      [holder.unitId]
    );
    const unit = unitRows[0] || {};
    const requesterUnitName = requesterNameFor({
      holderType: unit.unit_type, alertStatus: "sent", companyName: requester.company_name, requesterType: requester.unit_type,
    });
    // Demo companies never reach a real Telegram account.
    if (unit.telegram_chat_id && !unit.sandbox_id) {
      sendWaveAlertToHolder({
        chatId: unit.telegram_chat_id,
        language: unit.alert_language,
        alertId,
        request: requestRow,
        requesterUnitName,
        holderMatch: kind === "match" ? holder : null,
      }).catch((err) => console.warn("[wave] Telegram send failed:", err.message));
    }

    emitUnitEvent(holder.unitId, "alert:incoming", { alertId, requestId: requestRow.id });
  }

  if (created.length) {
    emitUnitEvent(requestRow.requester_unit_id, "wave:dispatched", {
      requestId: requestRow.id,
      waveNumber,
      alerts: created.map(publicAlert),
    });
  }
  return created;
}

async function alertedUnits(requestId) {
  const { rows } = await query(`SELECT holder_unit_id FROM wave_alerts WHERE request_id = $1`, [requestId]);
  return new Set(rows.map((r) => r.holder_unit_id));
}

/** Dealers nearby who do not list the part. They may still have it: most shelves are not fully listed. */
async function dealersToAsk(requestRow, alerted) {
  const { rows: me } = await query(`SELECT lat, lng, sandbox_id FROM units WHERE id = $1`, [requestRow.requester_unit_id]);
  if (!me[0]) return [];
  const { identity } = identifyRequest(requestRow.raw_query, requestRow.normalized_part_key || {});
  const { rows } = await query(
    `SELECT u.id, u.lat, u.lng,
            EXISTS (SELECT 1 FROM stock_items s WHERE s.unit_id = u.id AND s.shared AND s.category = $3) AS same_category
     FROM units u
     WHERE u.unit_type = 'dealer' AND u.approval_status = 'approved' AND u.id <> $1
       AND u.sandbox_id IS NOT DISTINCT FROM $2`,
    [requestRow.requester_unit_id, me[0].sandbox_id, identity.category]
  );
  return rows
    .map((r) => ({ unitId: r.id, km: haversineKm(me[0].lat, me[0].lng, r.lat, r.lng), sameCategory: r.same_category }))
    .filter((r) => r.km !== null && r.km <= env.matchRadiusKm && !alerted.has(r.unitId))
    .sort((a, b) => Number(b.sameCategory) - Number(a.sameCategory) || a.km - b.km)
    .slice(0, ASK_SIZE);
}

/**
 * First wave, with the suppliers the person picked. holderIds are the per-request refs shown in the app.
 * Without holderIds the best WAVE_SIZE are asked.
 */
export async function dispatchWave({ requestRow, waveNumber = 1, holderIds }) {
  const radiusKm = requestRow.search_radius_km || env.matchRadiusKm;
  const { holders } = await findMatchesForRequest({
    requesterUnitId: requestRow.requester_unit_id,
    rawQuery: requestRow.raw_query,
    partKey: requestRow.normalized_part_key,
    radiusKm,
  });
  const alerted = await alertedUnits(requestRow.id);
  const fresh = holders.filter((h) => !alerted.has(h.unitId));
  const targets = holderIds?.length
    ? fresh.filter((h) => holderIds.includes(holderRef(requestRow.id, h.unitId)))
    : fresh.slice(0, WAVE_SIZE);

  const created = await sendAlerts({ requestRow, waveNumber, targets, kind: "match" });
  if (created.length === 0) {
    // A second click on the same button must not start the next wave.
    const alreadyAsked = targets.length > 0 || holderIds?.some((ref) => [...alerted].some((id) => holderRef(requestRow.id, id) === ref));
    return alreadyAsked ? [] : (await advanceRequest(requestRow.id, { force: true })).alerts;
  }
  await query(
    `UPDATE requests SET wave_count = GREATEST(wave_count, $2), search_radius_km = $3, search_stage = 'matching', next_wave_at = ${nextWaveSql}
     WHERE id = $1`,
    [requestRow.id, waveNumber, radiusKm]
  );
  return created;
}

// The first half is true only once the latest wave has really gone out. Without it, a second No arriving
// while that wave is being sent would start another one.
const NOBODY_LEFT_TO_WAIT_FOR = `(
  EXISTS (SELECT 1 FROM wave_alerts wa WHERE wa.request_id = r.id AND wa.wave_number = seen.wave_count)
  AND NOT EXISTS (SELECT 1 FROM wave_alerts wa WHERE wa.request_id = r.id AND wa.status IN ('sent', 'seen')))`;

/** A company that lost its approval must not have suppliers asked for it. */
const REQUESTER_APPROVED = `EXISTS (SELECT 1 FROM units u WHERE u.id = r.requester_unit_id AND u.approval_status = 'approved')`;

/**
 * Takes the next step for a request: more suppliers, then a wider circle, then nearby dealers who do
 * not list the part, then "nobody left". The UPDATE claims the step, so two servers or a timer and a
 * reply arriving together cannot send the same wave twice.
 *
 * force: take the step now. Otherwise only when the wait is over or everyone asked has said no.
 */
export async function advanceRequest(requestId, { force = false } = {}) {
  const { rows } = await query(
    `UPDATE requests r
     SET wave_count = r.wave_count + 1, next_wave_at = ${nextWaveSql}
     FROM (SELECT id, wave_count FROM requests WHERE id = $1 FOR UPDATE) seen
     WHERE r.id = seen.id AND r.status IN ('open', 'matched') AND r.search_stage <> 'exhausted'
       AND ${REQUESTER_APPROVED}
       AND ($2::boolean OR (
         NOT EXISTS (SELECT 1 FROM wave_alerts wa WHERE wa.request_id = r.id AND wa.status = 'yes')
         AND (r.next_wave_at <= NOW() OR ${NOBODY_LEFT_TO_WAIT_FOR})))
     RETURNING r.*`,
    [requestId, force]
  );
  const requestRow = rows[0];
  if (!requestRow) return { stage: null, alerts: [] };
  const waveNumber = requestRow.wave_count;

  if (requestRow.search_stage === "matching") {
    const alerted = await alertedUnits(requestId);
    const start = requestRow.search_radius_km || env.matchRadiusKm;
    for (const radiusKm of radiusSteps().filter((km) => km >= start)) {
      const { holders } = await findMatchesForRequest({
        requesterUnitId: requestRow.requester_unit_id,
        rawQuery: requestRow.raw_query,
        partKey: requestRow.normalized_part_key,
        radiusKm,
      });
      const targets = holders.filter((h) => !alerted.has(h.unitId)).slice(0, WAVE_SIZE);
      if (targets.length === 0) continue;
      await query(`UPDATE requests SET search_radius_km = $2 WHERE id = $1`, [requestId, radiusKm]);
      return { stage: "matching", alerts: await sendAlerts({ requestRow, waveNumber, targets, kind: "match" }) };
    }
    const dealers = await dealersToAsk(requestRow, alerted);
    if (dealers.length) {
      await query(`UPDATE requests SET search_stage = 'asking' WHERE id = $1`, [requestId]);
      return { stage: "asking", alerts: await sendAlerts({ requestRow, waveNumber, targets: dealers, kind: "ask" }) };
    }
  }

  // Everyone who could be asked has been asked. Say so instead of leaving a countdown running.
  await query(`UPDATE requests SET search_stage = 'exhausted', next_wave_at = NULL WHERE id = $1`, [requestId]);
  emitUnitEvent(requestRow.requester_unit_id, "wave:exhausted", { requestId });
  const { rows: units } = await query(`SELECT telegram_chat_id, alert_language, sandbox_id FROM units WHERE id = $1`, [requestRow.requester_unit_id]);
  if (units[0]?.telegram_chat_id && !units[0].sandbox_id) {
    sendNoSupplierLeft({ chatId: units[0].telegram_chat_id, language: units[0].alert_language, partName: requestRow.raw_query })
      .catch((err) => console.warn("[wave] Telegram send failed:", err.message));
  }
  return { stage: "exhausted", alerts: [] };
}

/** After a No or a withdrawal: move on at once if nobody is left to wait for. */
export async function advanceIfNobodyLeft(requestId) {
  try {
    return await advanceRequest(requestId);
  } catch (err) {
    // The reply itself is already saved; the timer will take the next step.
    console.warn("[wave] Could not move to the next suppliers yet:", err.message);
    return { stage: null, alerts: [] };
  }
}

/** Timer: state lives in the database, so this also works after a restart or on several servers. */
export async function escalateDueWaves() {
  const { rows } = await query(
    `SELECT r.id FROM requests r
     WHERE r.status IN ('open', 'matched') AND r.next_wave_at <= NOW() AND r.search_stage <> 'exhausted'
       AND ${REQUESTER_APPROVED}
       AND r.started_at > NOW() - INTERVAL '${MAX_AGE_HOURS} hours'
       AND NOT EXISTS (SELECT 1 FROM wave_alerts wa WHERE wa.request_id = r.id AND wa.status = 'yes')
     ORDER BY r.next_wave_at LIMIT 50`
  );
  for (const { id } of rows) await advanceRequest(id);
  return rows.length;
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
