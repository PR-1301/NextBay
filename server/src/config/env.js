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
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  enableDemoAuth:
    process.env.ENABLE_DEMO_AUTH === "true" || (process.env.ENABLE_DEMO_AUTH !== "false" && nodeEnv !== "production"),
  groqApiKey: process.env.GROQ_API_KEY || process.env.GROQ_API || "",
  groqVisionModel: process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b",
  groqTextModel: process.env.GROQ_TEXT_MODEL || "openai/gpt-oss-120b",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
};
