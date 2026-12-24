import crypto from "node:crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { hashPassword, verifyPassword } from "../middleware/auth.js";

/**
 * Creates (or updates the password of) the single admin account from
 * ADMIN_USERNAME / ADMIN_PASSWORD. Does nothing when either is missing.
 */
export async function ensureAdminAccount() {
  if (!env.adminUsername || !env.adminPassword) return false;
  if (env.adminPassword.length < 10) {
    console.warn("[admin] ADMIN_PASSWORD must be at least 10 characters; admin account not created.");
    return false;
  }
  const { rows } = await query(`SELECT id, password_hash FROM admins WHERE username = $1`, [env.adminUsername]);
  if (rows.length === 0) {
    await query(`INSERT INTO admins (id, username, password_hash) VALUES ($1, $2, $3)`, [
      `adm-${crypto.randomUUID().slice(0, 8)}`,
      env.adminUsername,
      hashPassword(env.adminPassword),
    ]);
    console.log("[admin] Admin account created.");
  } else if (!verifyPassword(env.adminPassword, rows[0].password_hash)) {
    await query(`UPDATE admins SET password_hash = $2 WHERE id = $1`, [rows[0].id, hashPassword(env.adminPassword)]);
    console.log("[admin] Admin password updated from environment.");
  }
  return true;
}
