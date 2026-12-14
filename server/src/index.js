import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { checkDbHealth } from "./db/pool.js";
import alertsRoutes from "./routes/alerts.js";
import authRoutes from "./routes/auth.js";
import eventsRoutes from "./routes/events.js";
import requestsRoutes from "./routes/requests.js";
import stockRoutes from "./routes/stock.js";
import { startTelegramBot } from "./services/telegramBot.js";

const app = express();

app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: "5mb" }));

app.get("/health", async (_req, res) => {
  try {
    const dbOk = await checkDbHealth();
    res.json({ ok: true, db: dbOk ? "connected" : "unavailable" });
  } catch (err) {
    res.status(503).json({ ok: false, db: "error", error: err.message });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/requests", requestsRoutes);
app.use("/api/alerts", alertsRoutes);
app.use("/api/events", eventsRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use((err, _req, res, _next) => {
  console.error("[server] Error:", err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || "Internal server error",
  });
});

app.listen(env.port, () => {
  console.log(`[server] SpareLink API listening on http://localhost:${env.port}`);
  startTelegramBot();
});
