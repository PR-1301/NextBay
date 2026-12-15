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
    cluster_id: "midc-nagpur",
    lat: 21.1102,
    lng: 78.9939,
    address: "Plot E-14, MIDC Hingna, Nagpur",
    phone: "+91 98230 44120",
    trust_score: 92,
    credits: 420,
    hourly_downtime_cost: 18000,
    machines: ["Lathe Line 2", "CNC Milling #4", "Hydraulic Press A", "Conveyor Drive 1"],
    contactPerson: "Rajesh Kulkarni",
    userId: "usr-factory-demo",
    isDemo: true,
  },
  {
    id: "unit-dealer-1",
    company_name: "Shree Ganesh Bearings & Spares",
    name: "Shree Ganesh Bearings & Spares",
    unit_type: "dealer",
    cluster_id: "midc-nagpur",
    lat: 21.1088,
    lng: 79.0042,
    address: "Shop 8, Hingna MIDC T-Point, Nagpur",
    phone: "+91 98221 77810",
    trust_score: 96,
    credits: 680,
    hourly_downtime_cost: 0,
    machines: [],
    contactPerson: "Vikram Deshmukh",
    userId: "usr-dealer-demo",
    isDemo: true,
  },
  {
    id: "unit-hingna-2",
    company_name: "Vidarbha Precision",
    name: "Vidarbha Precision — Unit D",
    unit_type: "factory",
    cluster_id: "midc-nagpur",
    lat: 21.1147,
    lng: 78.9814,
    address: "Plot C-22, Electronic Zone, MIDC Hingna, Nagpur",
    phone: "+91 98231 11902",
    trust_score: 90,
    credits: 340,
    hourly_downtime_cost: 15000,
    machines: ["VMC Milling #2", "Surface Grinder 1"],
    contactPerson: "Nitin Gadkari",
    userId: "usr-hingna-2",
    isDemo: false,
  },
  {
    id: "unit-hingna-repair",
    company_name: "Mahalaxmi Industrial Mart & Repair",
    name: "Mahalaxmi Industrial Mart & Repair",
    unit_type: "repair_shop",
    cluster_id: "midc-nagpur",
    lat: 21.1218,
    lng: 78.9912,
    address: "Gate 4, Wadi-Hingna Road, Nagpur",
    phone: "+91 97650 88214",
    trust_score: 88,
    credits: 290,
    hourly_downtime_cost: 0,
    machines: ["Rewinding Bay 1", "Lathe Repair #3"],
    contactPerson: "Prakash Sawant",
    userId: "usr-hingna-repair",
    isDemo: false,
  },
  {
    id: "unit-mihan-1",
    company_name: "Orange City Aero & Machining",
    name: "Orange City Aero & Machining — SEZ",
    unit_type: "factory",
    cluster_id: "mihan-nagpur",
    lat: 21.0642,
    lng: 79.0348,
    address: "Plot S-18, Sector E, MIHAN SEZ, Nagpur",
    phone: "+91 98234 55101",
    trust_score: 94,
    credits: 510,
    hourly_downtime_cost: 22000,
    machines: ["5-Axis CNC #2", "Hydraulic Test Rig"],
    contactPerson: "Sandeep Deshpande",
    userId: "usr-mihan-1",
    isDemo: false,
  },
  {
    id: "unit-mihan-dealer",
    company_name: "Deccan MRO & Spares Hub",
    name: "Deccan MRO & Spares Hub",
    unit_type: "dealer",
    cluster_id: "mihan-nagpur",
    lat: 21.0812,
    lng: 79.0518,
    address: "Unit 4, Cargo & Logistics Park, MIHAN, Nagpur",
    phone: "+91 98229 33410",
    trust_score: 95,
    credits: 610,
    hourly_downtime_cost: 0,
    machines: [],
    contactPerson: "Anil Borkar",
    userId: "usr-mihan-dealer",
    isDemo: true,
  },
  {
    id: "unit-hingna-dealer-2",
    company_name: "Nagpur Industrial Spares & Seals",
    name: "Nagpur Industrial Spares & Seals",
    unit_type: "dealer",
    cluster_id: "midc-nagpur",
    lat: 21.1165,
    lng: 78.9985,
    address: "Shop 14, Hingna MIDC Main Road, Nagpur",
    phone: "+91 98235 64210",
    trust_score: 93,
    credits: 540,
    hourly_downtime_cost: 0,
    machines: [],
    contactPerson: "Amitabh Joshi",
    userId: "usr-hingna-dealer-2",
    isDemo: true,
  },
];

async function init() {
  const rawUrl = env.directDatabaseUrl;
  if (!rawUrl) {
    throw new Error("DATABASE_URL is not configured in server/.env");
  }
  const connectionString =
    rawUrl.includes("sslmode=require") && !rawUrl.includes("uselibpqcompat=")
      ? rawUrl.replace("sslmode=require", "uselibpqcompat=true&sslmode=require")
      : rawUrl;

  const client = new Client({
    connectionString,
    ssl: connectionString.includes("sslmode=")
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

        -- Phase 4 additive columns on handovers & loans
        ALTER TABLE handovers ADD COLUMN IF NOT EXISTS stock_item_id TEXT REFERENCES stock_items(id) ON DELETE SET NULL;
        ALTER TABLE handovers ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE handovers ADD COLUMN IF NOT EXISTS terms JSONB;
        ALTER TABLE handovers ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
        ALTER TABLE handovers ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

        ALTER TABLE loans ADD COLUMN IF NOT EXISTS part_name TEXT;
        ALTER TABLE loans ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE loans ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ;
        ALTER TABLE loans ADD COLUMN IF NOT EXISTS last_reminded_at TIMESTAMPTZ;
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
           unit_type = EXCLUDED.unit_type,
           cluster_id = EXCLUDED.cluster_id,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           address = EXCLUDED.address`,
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
        `INSERT INTO users (id, unit_id, name, is_demo)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET is_demo = $4`,
        [u.userId, u.id, u.contactPerson, u.isDemo === true]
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
      {
        id: "stk-hingna-1",
        unit_id: "unit-hingna-2",
        raw_text: "FAG 6205-2RS bearing",
        cleaned_name: "FAG 6205-2RS Deep-Groove Bearing",
        category: "Bearing",
        part_code: "6205",
        dimensions: "25 × 52 × 15 mm",
        variant: "2RS (Rubber Seal)",
        brand: "FAG",
        quantity: 5,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-hingna-repair-1",
        unit_id: "unit-hingna-repair",
        raw_text: "25x40x7 oil seal substitute sleeve",
        cleaned_name: "25×40×7 Custom Brass Sleeve / Oil Seal",
        category: "Oil Seal",
        part_code: "25×40×7",
        dimensions: "25 × 40 × 7 mm",
        variant: "Fabricated / Repair",
        brand: "Generic",
        quantity: 3,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-mihan-1",
        unit_id: "unit-mihan-1",
        raw_text: "LC1D18 Schneider contactor",
        cleaned_name: "Schneider TeSys LC1D18 Contactor",
        category: "Contactor",
        part_code: "LC1D18",
        dimensions: "18A 3-Pole 230V",
        variant: "AC Coil",
        brand: "Schneider",
        quantity: 4,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-mihan-dealer-1",
        unit_id: "unit-mihan-dealer",
        raw_text: "SKF 6205-2RS bearing",
        cleaned_name: "SKF 6205-2RS Deep-Groove Bearing",
        category: "Bearing",
        part_code: "6205",
        dimensions: "25 × 52 × 15 mm",
        variant: "2RS (Rubber Seal)",
        brand: "SKF",
        quantity: 14,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-hingna-dealer-2-1",
        unit_id: "unit-hingna-dealer-2",
        raw_text: "SKF 6205-2RS bearing",
        cleaned_name: "SKF 6205-2RS Deep-Groove Bearing",
        category: "Bearing",
        part_code: "6205",
        dimensions: "25 × 52 × 15 mm",
        variant: "2RS (Rubber Seal)",
        brand: "SKF",
        quantity: 9,
        unit_measure: "pcs",
        shared: true,
      },
      {
        id: "stk-hingna-dealer-2-2",
        unit_id: "unit-hingna-dealer-2",
        raw_text: "Fenner B-52 V-belt",
        cleaned_name: "Fenner B-52 Classical V-Belt",
        category: "V-Belt",
        part_code: "B-52",
        dimensions: "17 × 11 × 1321 mm",
        variant: "Classical B-Section",
        brand: "Fenner",
        quantity: 7,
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
