import pg from "pg";
import { env } from "../config/env.js";
import { APPROVAL_SCHEMA_SQL } from "./approvalSchema.js";
import { applyUpgradeSchema } from "./upgradeSchema.js";

const { Pool } = pg;

if (!env.databaseUrl) {
  console.warn("[db] DATABASE_URL / DATABASE_URL_POOLED is not set in server/.env");
}

function normalizeConnectionString(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const url = new URL(rawUrl);
    const sslmode = url.searchParams.get("sslmode");
    if (sslmode && !url.searchParams.has("uselibpqcompat")) {
      // Avoid pg-connection-string v3 deprecation warning when using explicit ssl options
      url.searchParams.set("uselibpqcompat", "true");
    }
    return url.toString();
  } catch {
    return rawUrl;
  }
}

const connectionString = normalizeConnectionString(env.databaseUrl);
const useSsl =
  Boolean(env.databaseUrl) &&
  (env.databaseUrl.includes("sslmode=") || env.databaseUrl.includes("neon.tech"));

export const pool = new Pool({
  connectionString,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 10000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

const TRANSIENT_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "EPIPE", "57P01", "57P02", "57P03"]);

function isTransientDbError(err) {
  if (!err) return false;
  if (TRANSIENT_CODES.has(err.code)) return true;
  const msg = String(err.message || "");
  return (
    msg.includes("ECONNRESET") ||
    msg.includes("Connection terminated unexpectedly") ||
    msg.includes("Client has encountered a connection error")
  );
}

pool.on("error", (err) => {
  if (isTransientDbError(err)) {
    console.warn("[db] Idle client disconnected (pool will open a fresh connection):", err.message);
    return;
  }
  console.error("[db] Unexpected idle client error:", err.message);
});

export async function query(text, params = []) {
  try {
    return await pool.query(text, params);
  } catch (err) {
    if (isTransientDbError(err)) {
      return await pool.query(text, params);
    }
    throw err;
  }
}

export async function checkDbHealth() {
  const res = await query("SELECT 1 AS ok");
  return res.rows[0]?.ok === 1;
}

/**
 * Ensures auth columns exist on pre-existing databases without requiring a manual db:init.
 */
export async function ensureAuthSchema() {
  await query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
    UPDATE users
    SET is_demo = (id IN ('usr-factory-demo', 'usr-dealer-demo', 'usr-mihan-dealer', 'usr-hingna-dealer-2'))
    WHERE username IS NULL AND password_hash IS NULL;
    ALTER TABLE loans ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMPTZ;
    ALTER TABLE loans ADD COLUMN IF NOT EXISTS dispute_reason TEXT;
  `);

  // Company approval columns and tables. Existing units default to 'approved'.
  await query(APPROVAL_SCHEMA_SQL);
  await applyUpgradeSchema(query);

  // One alert per holder per request. Older databases may already contain duplicates;
  // leave that data alone (dispatch also de-duplicates in code) and just report it.
  try {
    await query(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_wave_alerts_request_holder
       ON wave_alerts (request_id, holder_unit_id)`
    );
  } catch (err) {
    if (err.code !== "23505") throw err;
    console.warn("[db] wave_alerts already has duplicate (request, holder) rows; unique index not created.");
  }
}
