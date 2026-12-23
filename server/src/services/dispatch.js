/**
 * Who to ask first, in minutes:
 *
 *     minutes to reply + minutes to collect
 *       + chance of a No      x the 5 minutes until the next suppliers are asked
 *       + chance it won't fit x the wasted trip
 *
 * In benchmark/dispatch.js (a simulation) this is only slightly faster than asking the nearest first;
 * what it mainly saves is wasted trips. Do not present it as a measured speed-up.
 *
 * Reply time and chance of a yes come from the supplier's own alert history. A supplier with little
 * history is pulled towards the starting values below, so one lucky reply does not make a favourite.
 * The starting values and the fit weights are our assumptions, not measured data.
 */

export const PRIOR = { alerts: 4, yes: 2, replyMin: 6 };
const NO_COST_MIN = 5;
/** Removing the wrong part and starting again, on top of the trip. */
const MISFIT_COST_MIN = 20;
export const FIT_CHANCE = { 1: 1, 2: 0.95, 3: 0.7, 4: 0.5 };

/** City roads for the first 10 km, open road after that, plus time to park and collect. */
export function travelMinutes(km) {
  const city = Math.min(km, 10) * 3;
  const road = Math.max(0, km - 10) * 1.4;
  return Math.max(5, Math.round(city + road + 4));
}

/** A listing nobody has touched for months is less likely to still be on the shelf. */
export function freshness(ageDays) {
  return Math.max(0.6, 1 - Math.max(0, ageDays) / 300);
}

/** @param history { alerts, yes, withdrawn, replyMin } from past alerts of this supplier */
export function rankSupplier({ km, tier, ageDays = 0, history = {}, confirmedSwaps = 0 }) {
  const alerts = Number(history.alerts) || 0;
  const kept = Math.max(0, (Number(history.yes) || 0) - (Number(history.withdrawn) || 0));
  const chanceYes = ((kept + PRIOR.yes) / (alerts + PRIOR.alerts)) * freshness(ageDays);
  const known = Number(history.replyMin);
  const weight = Math.min(alerts, 10) / (Math.min(alerts, 10) + PRIOR.alerts);
  const replyMin = Number.isFinite(known) && history.replyMin !== null ? known * weight + PRIOR.replyMin * (1 - weight) : PRIOR.replyMin;
  const collectMin = travelMinutes(km);
  const fit = Math.min(1, (FIT_CHANCE[tier] ?? 0.5) + Math.min(confirmedSwaps, 5) * 0.04);
  return {
    expectedMin: Math.round(replyMin + collectMin + (1 - chanceYes) * NO_COST_MIN + chanceYes * (1 - fit) * (collectMin + MISFIT_COST_MIN)),
    replyMin: Math.round(replyMin),
    collectMin,
    chanceYes: Number(chanceYes.toFixed(2)),
    fit: Number(fit.toFixed(2)),
    alertsSeen: alerts,
  };
}

export const HISTORY_SQL = `
  SELECT holder_unit_id AS unit_id,
         COUNT(*)::int AS alerts,
         COUNT(*) FILTER (WHERE status IN ('yes', 'partial') OR withdrawn_at IS NOT NULL
                             OR (status = 'expired' AND responded_at IS NOT NULL))::int AS yes,
         COUNT(*) FILTER (WHERE withdrawn_at IS NOT NULL)::int AS withdrawn,
         (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (responded_at - created_at)) / 60)
            FILTER (WHERE responded_at IS NOT NULL))::float AS reply_min
  FROM wave_alerts
  WHERE holder_unit_id = ANY($1::text[])
    -- An alert that was closed within ten minutes because someone else said yes tells us nothing.
    AND (responded_at IS NOT NULL OR COALESCE(closed_at, NOW()) - created_at > INTERVAL '10 minutes')
  GROUP BY holder_unit_id`;
