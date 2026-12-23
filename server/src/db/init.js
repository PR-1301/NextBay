import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { env } from "../config/env.js";
import { APPROVAL_SCHEMA_SQL } from "./approvalSchema.js";
import { applyUpgradeSchema } from "./upgradeSchema.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { Client } = pg;

const SEED_UNITS = [
  {
    id: "unit-b",
    company_name: "Bharat Gears",
    name: "Bharat Gears — Unit B",
    unit_type: "factory",
    cluster_id: "demo-estate",
    lat: 21.1102,
    lng: 78.9939,
    address: "Plot E-14, Industrial Estate, Phase 1",
    phone: "+91 00000 00001",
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
    cluster_id: "demo-estate",
    lat: 21.1088,
    lng: 79.0042,
    address: "Shop 8, Industrial Estate Main Gate",
    phone: "+91 00000 00002",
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
    company_name: "Apex Precision",
    name: "Apex Precision — Unit D",
    unit_type: "factory",
    cluster_id: "demo-estate",
    lat: 21.1147,
    lng: 78.9814,
    address: "Plot C-22, Electronic Zone, Industrial Estate",
    phone: "+91 00000 00003",
    trust_score: 90,
    credits: 340,
    hourly_downtime_cost: 15000,
    machines: ["VMC Milling #2", "Surface Grinder 1"],
    contactPerson: "Nikhil Rane",
    userId: "usr-hingna-2",
    isDemo: false,
  },
  {
    id: "unit-hingna-repair",
    company_name: "Mahalaxmi Industrial Mart & Repair",
    name: "Mahalaxmi Industrial Mart & Repair",
    unit_type: "repair_shop",
    cluster_id: "demo-estate",
    lat: 21.1218,
    lng: 78.9912,
    address: "Gate 4, Estate Link Road",
    phone: "+91 00000 00004",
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
    company_name: "Skyline Aero & Machining",
    name: "Skyline Aero & Machining — Export Zone",
    unit_type: "factory",
    cluster_id: "demo-estate",
    lat: 21.0642,
    lng: 79.0348,
    address: "Plot S-18, Sector E, Export Zone",
    phone: "+91 00000 00005",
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
    company_name: "Central MRO & Spares Hub",
    name: "Central MRO & Spares Hub",
    unit_type: "dealer",
    cluster_id: "demo-estate",
    lat: 21.0812,
    lng: 79.0518,
    address: "Unit 4, Cargo & Logistics Park",
    phone: "+91 00000 00006",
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
    company_name: "Prime Industrial Spares & Seals",
    name: "Prime Industrial Spares & Seals",
    unit_type: "dealer",
    cluster_id: "demo-estate",
    lat: 21.1165,
    lng: 78.9985,
    address: "Shop 14, Estate Main Road",
    phone: "+91 00000 00007",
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

    await client.query(APPROVAL_SCHEMA_SQL);

    console.log("[db:init] Schema applied successfully.");

    for (const u of SEED_UNITS) {
      await client.query(
        `INSERT INTO units (id, company_name, name, unit_type, cluster_id, lat, lng, address, phone, trust_score, credits, hourly_downtime_cost, machines)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           company_name = EXCLUDED.company_name,
           name = EXCLUDED.name,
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
      {"id": "stk-sample-sg-1", "unit_id": "unit-dealer-1", "raw_text": "SKF 6203-2Z Deep-Groove Bearing", "cleaned_name": "SKF 6203-2Z Deep-Groove Bearing", "category": "Bearing", "part_code": "6203", "dimensions": "17 × 40 × 12 mm", "variant": "2Z (Metal Shield)", "brand": "SKF", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-sg-2", "unit_id": "unit-dealer-1", "raw_text": "SKF 6305-2RS Deep-Groove Bearing", "cleaned_name": "SKF 6305-2RS Deep-Groove Bearing", "category": "Bearing", "part_code": "6305", "dimensions": "25 × 62 × 17 mm", "variant": "2RS (Rubber Seal)", "brand": "SKF", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-sg-3", "unit_id": "unit-dealer-1", "raw_text": "NBC 6206-2RS Deep-Groove Bearing", "cleaned_name": "NBC 6206-2RS Deep-Groove Bearing", "category": "Bearing", "part_code": "6206", "dimensions": "30 × 62 × 16 mm", "variant": "2RS (Rubber Seal)", "brand": "NBC", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-sg-4", "unit_id": "unit-dealer-1", "raw_text": "Timken 30205 Taper Roller Bearing", "cleaned_name": "Timken 30205 Taper Roller Bearing", "category": "Bearing", "part_code": "30205", "dimensions": "25 × 52 × 16.25 mm", "variant": "Taper Roller", "brand": "Timken", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-sg-5", "unit_id": "unit-dealer-1", "raw_text": "UCP 205 Pillow Block Bearing", "cleaned_name": "UCP 205 Pillow Block Bearing", "category": "Bearing", "part_code": "UCP205", "dimensions": "25 mm bore", "variant": "Pillow Block", "brand": "NTN", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-sg-6", "unit_id": "unit-dealer-1", "raw_text": "FAG 22210 Spherical Roller Bearing", "cleaned_name": "FAG 22210 Spherical Roller Bearing", "category": "Bearing", "part_code": "22210", "dimensions": "50 × 90 × 23 mm", "variant": "Spherical Roller", "brand": "FAG", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-sg-7", "unit_id": "unit-dealer-1", "raw_text": "SKF LGMT 2 Bearing Grease", "cleaned_name": "SKF LGMT 2 Bearing Grease", "category": "Lubricant", "part_code": "LGMT2", "dimensions": "1 kg", "variant": "General Purpose", "brand": "SKF", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-dm-1", "unit_id": "unit-mihan-dealer", "raw_text": "Schneider TeSys LC1D25 Contactor", "cleaned_name": "Schneider TeSys LC1D25 Contactor", "category": "Contactor", "part_code": "LC1D25", "dimensions": "25A 3-Pole 230V", "variant": "AC Coil", "brand": "Schneider", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-dm-2", "unit_id": "unit-mihan-dealer", "raw_text": "Siemens 3RT2026 Contactor", "cleaned_name": "Siemens 3RT2026 Contactor", "category": "Contactor", "part_code": "3RT2026", "dimensions": "25A 3-Pole 230V", "variant": "AC Coil", "brand": "Siemens", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-dm-3", "unit_id": "unit-mihan-dealer", "raw_text": "L&T MN2 Thermal Overload Relay", "cleaned_name": "L&T MN2 Thermal Overload Relay", "category": "Relay", "part_code": "MN2", "dimensions": "9-15A", "variant": "Thermal Overload", "brand": "L&T", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-dm-4", "unit_id": "unit-mihan-dealer", "raw_text": "Omron E2E-X5ME1 Proximity Sensor", "cleaned_name": "Omron E2E-X5ME1 Proximity Sensor", "category": "Sensor", "part_code": "E2E-X5ME1", "dimensions": "M18, 5 mm range", "variant": "NPN NO", "brand": "Omron", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-dm-5", "unit_id": "unit-mihan-dealer", "raw_text": "Havells C32 Triple Pole MCB", "cleaned_name": "Havells C32 Triple Pole MCB", "category": "Circuit Breaker", "part_code": "C32", "dimensions": "32A 3-Pole", "variant": "C-Curve", "brand": "Havells", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-dm-6", "unit_id": "unit-mihan-dealer", "raw_text": "Festo 5/2 Solenoid Valve", "cleaned_name": "Festo 5/2 Solenoid Valve", "category": "Valve", "part_code": "VUVS-L20", "dimensions": "G1/8, 24V DC", "variant": "5/2 Way", "brand": "Festo", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-dm-7", "unit_id": "unit-mihan-dealer", "raw_text": "Janatics Pneumatic Cylinder 50x100", "cleaned_name": "Janatics Pneumatic Cylinder 50x100", "category": "Cylinder", "part_code": "A12-50-100", "dimensions": "50 mm bore × 100 mm stroke", "variant": "Double Acting", "brand": "Janatics", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-ni-1", "unit_id": "unit-hingna-dealer-2", "raw_text": "30x47x7 TC Rotary Oil Seal", "cleaned_name": "30x47x7 TC Rotary Oil Seal", "category": "Oil Seal", "part_code": "30×47×7", "dimensions": "30 × 47 × 7 mm", "variant": "Double Lip NBR", "brand": "CFW", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-ni-2", "unit_id": "unit-hingna-dealer-2", "raw_text": "35x52x8 TC Rotary Oil Seal", "cleaned_name": "35x52x8 TC Rotary Oil Seal", "category": "Oil Seal", "part_code": "35×52×8", "dimensions": "35 × 52 × 8 mm", "variant": "Double Lip Viton", "brand": "CFW", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-ni-3", "unit_id": "unit-hingna-dealer-2", "raw_text": "Fenner A-42 Classical V-Belt", "cleaned_name": "Fenner A-42 Classical V-Belt", "category": "V-Belt", "part_code": "A-42", "dimensions": "13 × 8 × 1067 mm", "variant": "Classical A-Section", "brand": "Fenner", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-ni-4", "unit_id": "unit-hingna-dealer-2", "raw_text": "Fenner C-90 Classical V-Belt", "cleaned_name": "Fenner C-90 Classical V-Belt", "category": "V-Belt", "part_code": "C-90", "dimensions": "22 × 14 × 2286 mm", "variant": "Classical C-Section", "brand": "Fenner", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-ni-5", "unit_id": "unit-hingna-dealer-2", "raw_text": "Diamond 08B-1 Roller Chain", "cleaned_name": "Diamond 08B-1 Roller Chain", "category": "Chain", "part_code": "08B-1", "dimensions": "12.7 mm pitch, 3 m", "variant": "Simplex", "brand": "Diamond", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-ni-6", "unit_id": "unit-hingna-dealer-2", "raw_text": "Lovejoy L-100 Jaw Coupling", "cleaned_name": "Lovejoy L-100 Jaw Coupling", "category": "Coupling", "part_code": "L-100", "dimensions": "Up to 35 mm bore", "variant": "With Rubber Spider", "brand": "Lovejoy", "quantity": 1, "unit_measure": "pcs", "shared": true},
      {"id": "stk-sample-ni-7", "unit_id": "unit-hingna-dealer-2", "raw_text": "Parker NBR O-Ring Kit", "cleaned_name": "Parker NBR O-Ring Kit", "category": "O-Ring", "part_code": "NBR-KIT", "dimensions": "Assorted 3-50 mm", "variant": "NBR 70 Shore", "brand": "Parker", "quantity": 1, "unit_measure": "pcs", "shared": true},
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

    // Runs last so the demo companies above are marked as demo data.
    await applyUpgradeSchema((sql, params) => client.query(sql, params));

    console.log("[db:init] Demo units, users & stock seeded.");
  } finally {
    await client.end();
  }
}

init().catch((err) => {
  console.error("[db:init] Failed:", err);
  process.exit(1);
});
