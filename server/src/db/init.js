import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { env } from "../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { Client } = pg;

const SEED_UNITS = [
  {
    id: "unit-b",
    company_name: "Bharat Gears",
    name: "Bharat Gears — Unit B",
    unit_type: "factory",
    cluster_id: "midc-bhosari",
    lat: 18.6298,
    lng: 73.8412,
    address: "Plot E-14, MIDC Bhosari, Pune",
    phone: "+91 98230 44120",
    trust_score: 92,
    credits: 420,
    hourly_downtime_cost: 18000,
    machines: ["Lathe Line 2", "CNC Milling #4", "Hydraulic Press A", "Conveyor Drive 1"],
    contactPerson: "Rajesh Kulkarni",
    userId: "usr-factory-demo",
  },
  {
    id: "unit-dealer-1",
    company_name: "Shree Ganesh Bearings & Spares",
    name: "Shree Ganesh Bearings & Spares",
    unit_type: "dealer",
    cluster_id: "midc-bhosari",
    lat: 18.6415,
    lng: 73.8548,
    address: "Shop 8, Industrial Estate Gate 2, Bhosari",
    phone: "+91 98221 77810",
    trust_score: 96,
    credits: 680,
    hourly_downtime_cost: 0,
    machines: [],
    contactPerson: "Vikram Deshmukh",
    userId: "usr-dealer-demo",
  },
];

async function init() {
  const connectionString = env.directDatabaseUrl;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured in server/.env");
  }

  const client = new Client({
    connectionString,
    ssl: connectionString.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
  });

  await client.connect();
  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
    await client.query(schemaSql);

    // Migrate existing Phase 1 tables if upgrading from the initial role-based schema
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'units' AND column_name = 'role'
        ) THEN
          ALTER TABLE units RENAME COLUMN role TO unit_type;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'units' AND column_name = 'company_name'
        ) THEN
          ALTER TABLE units ADD COLUMN company_name TEXT NOT NULL DEFAULT '';
          UPDATE units SET company_name = name WHERE company_name = '';
        END IF;

        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'role'
        ) THEN
          ALTER TABLE users DROP COLUMN role;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'units' AND column_name = 'telegram_chat_id'
        ) THEN
          ALTER TABLE units ADD COLUMN telegram_chat_id TEXT;
        END IF;
      END $$;
      DROP INDEX IF EXISTS idx_users_role;
    `);

    console.log("[db:init] Schema applied successfully.");

    for (const u of SEED_UNITS) {
      await client.query(
        `INSERT INTO units (id, company_name, name, unit_type, cluster_id, lat, lng, address, phone, trust_score, credits, hourly_downtime_cost, machines)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           company_name = EXCLUDED.company_name,
           unit_type = EXCLUDED.unit_type`,
        [
          u.id,
          u.company_name,
          u.name,
          u.unit_type,
          u.cluster_id,
          u.lat,
          u.lng,
          u.address,
          u.phone,
          u.trust_score,
          u.credits,
          u.hourly_downtime_cost,
          JSON.stringify(u.machines),
        ]
      );

      await client.query(
        `INSERT INTO users (id, unit_id, name)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO NOTHING`,
        [u.userId, u.id, u.contactPerson]
      );
    }

    const SEED_STOCK = [
      {
        id: "stk-1",
        unit_id: "unit-b",
        raw_text: "6205-2RS SKF brg",
        cleaned_name: "SKF 6205-2RS Deep-Groove Bearing",
        category: "Bearing",
        part_code: "6205",
        dimensions: "25 × 52 × 15 mm",
        variant: "2RS (Rubber Seal)",
        brand: "SKF",
        quantity: 4,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-2",
        unit_id: "unit-b",
        raw_text: "B-56 V-belt Fenner",
        cleaned_name: "Fenner B-56 Classical V-Belt",
        category: "V-Belt",
        part_code: "B-56",
        dimensions: "17 × 11 × 1422 mm",
        variant: "Classical Wrapped",
        brand: "Fenner",
        quantity: 6,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-3",
        unit_id: "unit-b",
        raw_text: "LC1D18 Schneider contactor",
        cleaned_name: "Schneider TeSys LC1D18 Contactor",
        category: "Contactor",
        part_code: "LC1D18",
        dimensions: "18A 3-Pole 230V",
        variant: "AC Coil",
        brand: "Schneider",
        quantity: 2,
        unit_measure: "pcs",
        shared: false,
      },
      {
        id: "stk-4",
        unit_id: "unit-b",
        raw_text: "Oil seal 25x40x7 Viton",
        cleaned_name: "25×40×7 TC Rotary Oil Seal",
        category: "Oil Seal",
        part_code: "25×40×7",
        dimensions: "25 × 40 × 7 mm",
        variant: "Double Lip Viton",
        brand: "CFW",
        quantity: 9,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-dealer-1",
        unit_id: "unit-dealer-1",
        raw_text: "SKF 6205-2RS bearing",
        cleaned_name: "SKF 6205-2RS Deep-Groove Bearing",
        category: "Bearing",
        part_code: "6205",
        dimensions: "25 × 52 × 15 mm",
        variant: "2RS (Rubber Seal)",
        brand: "SKF",
        quantity: 12,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-dealer-2",
        unit_id: "unit-dealer-1",
        raw_text: "FAG 6205-ZZ bearing",
        cleaned_name: "FAG 6205-ZZ Shielded Bearing",
        category: "Bearing",
        part_code: "6205",
        dimensions: "25 × 52 × 15 mm",
        variant: "ZZ (Metal Shield)",
        brand: "FAG",
        quantity: 8,
        unit_measure: "pcs",
        shared: true,
      },
    ];

    for (const s of SEED_STOCK) {
      await client.query(
        `INSERT INTO stock_items
           (id, unit_id, raw_text, cleaned_name, category, part_code, dimensions, variant, brand, quantity, unit_measure, shared)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          s.id,
          s.unit_id,
          s.raw_text,
          s.cleaned_name,
          s.category,
          s.part_code,
          s.dimensions,
          s.variant,
          s.brand,
          s.quantity,
          s.unit_measure,
          s.shared,
        ]
      );
    }

    console.log("[db:init] Demo units, users & stock seeded.");
  } finally {
    await client.end();
  }
}

init().catch((err) => {
  console.error("[db:init] Failed:", err);
  process.exit(1);
});
