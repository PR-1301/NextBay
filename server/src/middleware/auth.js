import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const VALID_UNIT_TYPES = ["factory", "dealer", "repair_shop"];

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      unitId: user.unit_id,
      name: user.name,
    },
    env.jwtSecret,
    { expiresIn: "7d" }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;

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
