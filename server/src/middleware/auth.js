import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const VALID_UNIT_TYPES = ["factory", "dealer", "repair_shop"];
export const AUTH_COOKIE_NAME = "nextbay_session";

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(String(password), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function parseCookies(cookieHeader = "") {
  const cookies = {};
  for (const part of String(cookieHeader).split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[name] = decodeURIComponent(val);
    } catch {
      cookies[name] = val;
    }
  }
  return cookies;
}

export function extractAuthToken(req) {
  // An explicit header wins: the split-screen demo acts as several companies next to a signed-in one.
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ") && header.length > 7) {
    return header.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie || "");
  return cookies[AUTH_COOKIE_NAME] || null;
}

export function setAuthCookie(res, token, { rememberMe = true } = {}) {
  const options = {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    path: "/",
  };
  if (rememberMe) {
    options.maxAge = SESSION_MAX_AGE_MS;
  }
  res.cookie(AUTH_COOKIE_NAME, token, options);
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    path: "/",
  });
}

export function signAuthToken(user, expiresIn = "7d") {
  return jwt.sign(
    {
      sub: user.id,
      unitId: user.unit_id,
      name: user.name,
    },
    env.jwtSecret,
    { expiresIn }
  );
}

export function requireAuth(req, res, next) {
  const token = extractAuthToken(req);

  if (!token) {
    return res.status(401).json({ error: "Missing authorization token" });
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    req.auth = {
      userId: decoded.sub,
      unitId: decoded.unitId,
      name: decoded.name,
    };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
