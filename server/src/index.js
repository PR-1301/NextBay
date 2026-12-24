import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { checkDbHealth, ensureAuthSchema } from "./db/pool.js";
import { requireApprovedUnit } from "./middleware/approval.js";
import { errorHandler } from "./middleware/errors.js";
import { createRateLimiter, securityHeaders } from "./middleware/security.js";
import { ensureAdminAccount } from "./services/adminAccount.js";
import alertsRoutes from "./routes/alerts.js";
import adminRoutes from "./routes/admin.js";
import authRoutes from "./routes/auth.js";
import demoRoutes from "./routes/demo.js";
import eventsRoutes from "./routes/events.js";
import handoversRoutes from "./routes/handovers.js";
import loansRoutes from "./routes/loans.js";
import metricsRoutes from "./routes/metrics.js";
import requestsRoutes from "./routes/requests.js";
import riskRoutes from "./routes/risk.js";
import stockRoutes from "./routes/stock.js";
import { startDemoCleanup } from "./services/demoService.js";
import { startLoanScheduler } from "./services/loanScheduler.js";
import { startTelegramBot } from "./services/telegramBot.js";
import { startWaveScheduler } from "./services/waveService.js";

const app = express();
app.disable("x-powered-by");
// Behind Render/Vercel the real client address is in X-Forwarded-For. Without this every visitor
// shares one IP, so the login rate limit would lock everybody out together.
// TRUST_PROXY = number of proxy hops in front of the app (Render alone: 1).
app.set("trust proxy", env.trustProxy);
app.use(securityHeaders);

app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json({ limit: "5mb" }));

let schemaInitPromise = null;
function ensureSchemaOnce() {
  if (!schemaInitPromise) {
    schemaInitPromise = ensureAuthSchema()
      .then(() => ensureAdminAccount())
      .catch((err) => {
        schemaInitPromise = null;
        console.error("[db] Auth schema migration failed:", err.message);
      });
  }
  return schemaInitPromise;
}

if (process.env.VERCEL) {
  app.use(async (_req, _res, next) => {
    await ensureSchemaOnce();
    next();
  });
}

app.get("/", (_req, res) => {
  res.json({ ok: true, service: "NextBay API", health: "/health" });
});

app.get("/health", async (_req, res) => {
  try {
    const dbOk = await checkDbHealth();
    res.json({ ok: true, db: dbOk ? "connected" : "unavailable" });
  } catch (err) {
    res.status(503).json({ ok: false, db: "error", error: err.message });
  }
});

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40 });
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/signup", authLimiter);
// Guessing the current password from a stolen session is limited separately.
app.use("/api/auth/password", createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 }));
app.use("/api/auth", authRoutes);
app.use("/api/demo/start", createRateLimiter({ windowMs: 60 * 60 * 1000, max: 30 }));
app.use("/api/demo", demoRoutes);
app.use("/api/admin/login", createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 }));
app.use("/api/admin", adminRoutes);

// Everything below needs an approved company.
app.use(["/api/stock", "/api/requests", "/api/alerts", "/api/handovers", "/api/loans", "/api/metrics", "/api/risk", "/api/events"], requireApprovedUnit);
app.use("/api/stock", stockRoutes);
app.use("/api/requests", requestsRoutes);
app.use("/api/alerts", alertsRoutes);
app.use("/api/handovers", handoversRoutes);
app.use("/api/loans", loansRoutes);
app.use("/api/metrics", metricsRoutes);
app.use("/api/risk", riskRoutes);
app.use("/api/events", eventsRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use(errorHandler);

async function startServer() {
  try {
    const dbOk = await checkDbHealth();
    if (dbOk) {
      console.log("[db] Neon Postgres connected.");
    }
    await ensureSchemaOnce();
  } catch (err) {
    console.error("[db] Auth schema migration failed:", err.message);
  }

  app.listen(env.port, () => {
    console.log(`[server] NextBay API listening on http://localhost:${env.port}`);
    startTelegramBot();
    startLoanScheduler();
    startWaveScheduler();
    startDemoCleanup();
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
