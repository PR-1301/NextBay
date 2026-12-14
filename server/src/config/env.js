import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || "development",
  databaseUrl: process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || "",
  directDatabaseUrl: process.env.DATABASE_URL || process.env.DATABASE_URL_POOLED || "",
  jwtSecret: process.env.JWT_SECRET || "sparelink-dev-secret-change-in-prod",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
};
