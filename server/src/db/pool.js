import pg from "pg";
import { env } from "../config/env.js";

const { Pool } = pg;

if (!env.databaseUrl) {
  console.warn("[db] DATABASE_URL / DATABASE_URL_POOLED is not set in server/.env");
}

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: env.databaseUrl.includes("sslmode=require")
    ? { rejectUnauthorized: false }
    : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on("error", (err) => {
  console.error("[db] Unexpected idle client error:", err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function checkDbHealth() {
  const res = await pool.query("SELECT 1 AS ok");
  return res.rows[0]?.ok === 1;
}

/**
 * Ensures auth columns exist on pre-existing databases without requiring a manual db:init.
 */
export async function ensureAuthSchema() {
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
    UPDATE users SET is_demo = TRUE WHERE username IS NULL AND password_hash IS NULL;
  `);
}
