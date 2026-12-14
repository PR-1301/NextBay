import express from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { subscribeUnitEvents } from "../services/eventBus.js";

const router = express.Router();

// GET /api/events — Server-Sent Events stream for real-time wave & alert updates
router.get("/", (req, res) => {
  const header = req.headers.authorization || "";
  const token =
    (header.startsWith("Bearer ") ? header.slice(7).trim() : null) ||
    (typeof req.query.token === "string" ? req.query.token : null);

  if (!token) {
    return res.status(401).json({ error: "Missing token" });
  }

  let unitId;
  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    unitId = decoded.unitId;
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ unitId })}\n\n`);

  const unsubscribe = subscribeUnitEvents(unitId, (payload) => {
    res.write(`event: ${payload.event}\ndata: ${JSON.stringify(payload.data)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(": ping\n\n");
  }, 25000);

  req.on("close", () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});

export default router;
