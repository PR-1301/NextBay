import express from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { blurPosition, holderRef } from "../services/privacy.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/metrics/cluster — aggregated cluster KPIs + recent activity for OverviewPage & MonitorPage
router.get("/cluster", async (req, res, next) => {
  try {
    const clusterId = String(req.query.clusterId || "").trim();
    // Only approved companies count, and demo companies are never mixed with real ones.
    const unitParams = [req.auth.unitId, ...(clusterId ? [clusterId] : [])];
    const scope = `u.sandbox_id IS NOT DISTINCT FROM (SELECT sandbox_id FROM units WHERE id = $1)${clusterId ? " AND u.cluster_id = $2" : ""}`;
    const unitClusterWhere = `WHERE u.approval_status = 'approved' AND ${scope}`;

    const [
      unitStatsRes,
      requestStatsRes,
      handoverStatsRes,
      myUnitRes,
      activityRes,
      unitsListRes,
    ] = await Promise.all([
      query(
        `SELECT
           COUNT(*)::int AS units_on_map,
           COUNT(DISTINCT u.cluster_id)::int AS clusters_covered,
           COUNT(*) FILTER (
             WHERE EXISTS (
               SELECT 1 FROM stock_items s
               WHERE s.unit_id = u.id AND s.shared = TRUE
             )
           )::int AS open_holders
         FROM units u
         ${unitClusterWhere}`,
        unitParams
      ),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE r.status IN ('open', 'matched', 'confirmed', 'handed_over'))::int AS pending_requests,
           COUNT(*) FILTER (WHERE r.status = 'line_running' AND NOT f.failed)::int AS breakdowns_solved,
           COUNT(*) FILTER (WHERE r.status IN ('confirmed', 'handed_over', 'line_running') AND NOT f.failed)::int AS fulfilled_requests,
           COUNT(*) FILTER (WHERE r.status <> 'cancelled')::int AS total_requests
         FROM requests r
         JOIN units u ON u.id = r.requester_unit_id
         -- A part that did not fit, or was not needed, solved nothing.
         CROSS JOIN LATERAL (
           SELECT EXISTS (SELECT 1 FROM handovers h WHERE h.request_id = r.id AND h.part_fit IN ('no', 'other')) AS failed
         ) f
         ${unitClusterWhere}`,
        unitParams
      ),
      query(
        `SELECT
           ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY h.downtime_min))::int AS median_downtime_min,
           SUM(h.cost_saved)::float AS total_cost_saved
         FROM handovers h
         JOIN requests r ON r.id = h.request_id
         JOIN units u ON u.id = r.requester_unit_id
         WHERE h.status = 'line_running' AND h.downtime_min IS NOT NULL
         AND h.part_fit IS DISTINCT FROM 'no' AND h.part_fit IS DISTINCT FROM 'other'
         AND ${scope}`,
        unitParams
      ),
      query(
        `SELECT id, company_name, name, unit_type, cluster_id, trust_score, credits,
                (SELECT COUNT(*)::int FROM stock_items WHERE unit_id = units.id) AS stock_items_count,
                (SELECT COUNT(*)::int FROM stock_items WHERE unit_id = units.id AND shared = TRUE) AS shared_items_count,
                (SELECT COUNT(*)::int FROM loans WHERE (borrower_unit_id = units.id OR lender_unit_id = units.id) AND status <> 'settled') AS open_loans_count
         FROM units
         WHERE id = $1`,
        [req.auth.unitId]
      ),
      query(
        `SELECT r.id, r.raw_query, r.machine_name, r.status, r.started_at, r.resolved_at,
                u.company_name AS requester_company,
                h.downtime_min, h.cost_saved, h.winning_holder_id,
                hu.company_name AS holder_company
         FROM requests r
         JOIN units u ON u.id = r.requester_unit_id
         LEFT JOIN handovers h ON h.request_id = r.id
         LEFT JOIN units hu ON hu.id = h.winning_holder_id
         ${unitClusterWhere} AND (r.requester_unit_id = $1 OR h.winning_holder_id = $1)
         ORDER BY COALESCE(r.resolved_at, r.confirmed_at, r.started_at) DESC
         LIMIT 12`,
        unitParams
      ),
      query(
        `SELECT u.id, u.company_name, u.name, u.unit_type, u.cluster_id, u.lat, u.lng, u.address, u.trust_score
         FROM units u
         ${unitClusterWhere}
         ORDER BY u.created_at ASC`,
        unitParams
      ),
    ]);

    const uStats = unitStatsRes.rows[0];
    const rStats = requestStatsRes.rows[0];
    const hStats = handoverStatsRes.rows[0];
    const totalReqs = rStats.total_requests || 0;
    // No requests yet means there is no rate, not a perfect one.
    const clusterFillRate = totalReqs > 0 ? Math.round((rStats.fulfilled_requests / totalReqs) * 100) : null;

    return res.json({
      kpis: {
        unitsOnMap: uStats.units_on_map,
        clustersCovered: uStats.clusters_covered,
        openHolders: uStats.open_holders,
        totalHolders: uStats.units_on_map,
        pendingRequests: rStats.pending_requests,
        breakdownsSolved: rStats.breakdowns_solved,
        medianDowntimeMin: hStats.median_downtime_min,
        totalCostSaved: hStats.total_cost_saved,
        clusterFillRate,
      },
      unitSummary: myUnitRes.rows[0] || null,
      // Other companies are points on a map: what kind and roughly where, never who.
      units: unitsListRes.rows.map((u) =>
        u.id === req.auth.unitId
          ? {
              id: u.id, companyName: u.company_name, name: u.name, unitType: u.unit_type,
              clusterId: u.cluster_id, lat: u.lat, lng: u.lng, address: u.address, trustScore: u.trust_score,
            }
          : {
              id: holderRef(`map|${req.auth.unitId}`, u.id), companyName: null, name: null, unitType: u.unit_type,
              clusterId: u.cluster_id, ...blurPosition(u.lat, u.lng, u.id), address: null, trustScore: null, approxLocation: true,
            }
      ),
      recentActivity: activityRes.rows.map((row) => ({
        id: row.id,
        partQuery: row.raw_query,
        machineName: row.machine_name,
        status: row.status,
        requesterCompany: row.requester_company,
        holderCompany: row.holder_company,
        downtimeMin: row.downtime_min,
        costSaved: row.cost_saved,
        startedAt: row.started_at,
        resolvedAt: row.resolved_at,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
