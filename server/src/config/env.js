import crypto from "node:crypto";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const nodeEnv = process.env.NODE_ENV || "development";
const rawJwtSecret = process.env.JWT_SECRET?.trim();

if (!rawJwtSecret && nodeEnv === "production") {
  throw new Error("JWT_SECRET environment variable must be set in production");
}

// Ephemeral per-process secret for local dev/test when JWT_SECRET is omitted (never a static string)
const jwtSecret = rawJwtSecret || crypto.randomBytes(32).toString("hex");

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv,
  databaseUrl: process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || "",
  directDatabaseUrl: process.env.DATABASE_URL || process.env.DATABASE_URL_POOLED || "",
  jwtSecret,
  trustProxy: Number.isInteger(Number(process.env.TRUST_PROXY)) && process.env.TRUST_PROXY !== "" ? Number(process.env.TRUST_PROXY) : nodeEnv === "production" ? 1 : 0,
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  enableDemoAuth:
    process.env.ENABLE_DEMO_AUTH === "true" || (process.env.ENABLE_DEMO_AUTH !== "false" && nodeEnv !== "production"),
  groqApiKey: process.env.GROQ_API_KEY || process.env.GROQ_API || "",
  groqVisionModel: process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b",
  groqTextModel: process.env.GROQ_TEXT_MODEL || "openai/gpt-oss-120b",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
  // Only changed by tests, which run against a fake Telegram on this computer.
  telegramApiBase: (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, ""),
  // Each visitor's private demo companies are deleted after this many hours.
  demoHours: 24,
  // How far (km, straight line) a supplier can be from the company that needs the part
  matchRadiusKm: Number(process.env.MATCH_RADIUS_KM) > 0 ? Number(process.env.MATCH_RADIUS_KM) : 50,
  // Company approval: hidden admin account, created/updated at server start when both are set
  adminUsername: (process.env.ADMIN_USERNAME || "").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "",
  // Optional email (Brevo). When unset, emails are skipped and only logged on the server.
  brevoApiKey: process.env.BREVO_API_KEY || "",
  brevoSenderEmail: process.env.BREVO_SENDER_EMAIL || "",
  brevoSenderName: process.env.BREVO_SENDER_NAME || "NextBay",
  // Optional document storage (Supabase Storage, private bucket)
  supabaseUrl: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  supabaseBucket: process.env.SUPABASE_BUCKET || "company-documents",
};
