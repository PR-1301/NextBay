import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { query as defaultQuery } from "../db/pool.js";
import { extractAuthToken } from "./auth.js";

/**
 * Blocks every app route for a company that is not approved yet.
 * Requests without a valid session pass through, so the route's own auth answers 401.
 */

const CACHE_MS = 10_000;
const cache = new Map();

export function invalidateApprovalCache(unitId) {
  if (unitId) cache.delete(unitId);
  else cache.clear();
}

export function createApprovalGate({ lookup } = {}) {
  const findStatus =
    lookup ||
    (async (unitId) => {
      const { rows } = await defaultQuery(`SELECT approval_status FROM units WHERE id = $1`, [unitId]);
      return rows[0]?.approval_status ?? null;
    });

  return async function requireApprovedUnit(req, res, next) {
    const token = extractAuthToken(req);
    if (!token) return next();

    let unitId;
    try {
      unitId = jwt.verify(token, env.jwtSecret).unitId;
    } catch {
      return next();
    }
    if (!unitId) return next();

    try {
      const hit = cache.get(unitId);
      let status;
      if (hit && hit.expires > Date.now()) {
        status = hit.status;
      } else {
        status = await findStatus(unitId);
        cache.set(unitId, { status, expires: Date.now() + CACHE_MS });
      }
      if (status === "approved") return next();
      if (status === null) return next(); // unit gone: route auth will report it
      return res.status(403).json({
        error: "Your company is not approved yet.",
        code: "APPROVAL_REQUIRED",
        approvalStatus: status,
      });
    } catch (err) {
      return next(err);
    }
  };
}

export const requireApprovedUnit = createApprovalGate();
