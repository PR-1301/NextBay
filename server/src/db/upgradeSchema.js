import { SEED_LINKS } from "../services/partFacts.js";

/** Demo companies created by db:init. They are kept apart so a real company never matches one. */
export const LEGACY_DEMO_SANDBOX = "legacy-demo";
const LEGACY_DEMO_UNITS = [
  "unit-b", "unit-dealer-1", "unit-hingna-2", "unit-hingna-repair", "unit-mihan-1", "unit-mihan-dealer", "unit-hingna-dealer-2",
];

/** Additive only and safe to run on every start: no column is dropped and no company row is removed. */
export const UPGRADE_SCHEMA_SQL = `
  ALTER TABLE units ADD COLUMN IF NOT EXISTS sandbox_id TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS alert_language TEXT NOT NULL DEFAULT 'en';
  ALTER TABLE units ADD COLUMN IF NOT EXISTS usual_wait_min INTEGER;
  CREATE INDEX IF NOT EXISTS idx_units_sandbox_id ON units(sandbox_id);

  ALTER TABLE requests ADD COLUMN IF NOT EXISTS usual_wait_min INTEGER;
  ALTER TABLE requests ADD COLUMN IF NOT EXISTS search_stage TEXT NOT NULL DEFAULT 'matching';
  ALTER TABLE requests ADD COLUMN IF NOT EXISTS search_radius_km INTEGER;
  ALTER TABLE requests ADD COLUMN IF NOT EXISTS wave_count INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE requests ADD COLUMN IF NOT EXISTS next_wave_at TIMESTAMPTZ;
  CREATE INDEX IF NOT EXISTS idx_requests_next_wave_at ON requests(next_wave_at) WHERE next_wave_at IS NOT NULL;

  ALTER TABLE wave_alerts ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'match';
  ALTER TABLE wave_alerts ADD COLUMN IF NOT EXISTS tier INTEGER;
  ALTER TABLE wave_alerts ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
  ALTER TABLE wave_alerts ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMPTZ;

  ALTER TABLE handovers ADD COLUMN IF NOT EXISTS usual_wait_min INTEGER;
  ALTER TABLE handovers ADD COLUMN IF NOT EXISTS part_fit TEXT;

  ALTER TABLE loans ADD COLUMN IF NOT EXISTS disputed_by TEXT;
  ALTER TABLE loans ADD COLUMN IF NOT EXISTS resolution_text TEXT;
  ALTER TABLE loans ADD COLUMN IF NOT EXISTS resolution_by TEXT;
  ALTER TABLE loans ADD COLUMN IF NOT EXISTS dispute_resolved_at TIMESTAMPTZ;

  CREATE TABLE IF NOT EXISTS part_links (
    id BIGSERIAL PRIMARY KEY,
    category TEXT NOT NULL,
    part_a TEXT NOT NULL,
    part_b TEXT NOT NULL,
    relation TEXT NOT NULL DEFAULT 'fits_if',
    condition TEXT,
    source_title TEXT,
    source_url TEXT,
    confirmed_count INTEGER NOT NULL DEFAULT 0,
    not_fit_count INTEGER NOT NULL DEFAULT 0,
    last_confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (part_a, part_b)
  );

  CREATE TABLE IF NOT EXISTS critical_parts (
    id TEXT PRIMARY KEY,
    unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    raw_query TEXT NOT NULL,
    part_key JSONB,
    machine_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_critical_parts_unit_id ON critical_parts(unit_id);

  CREATE TABLE IF NOT EXISTS telegram_prompts (
    chat_id TEXT PRIMARY KEY,
    alert_id TEXT NOT NULL REFERENCES wave_alerts(id) ON DELETE CASCADE,
    field TEXT NOT NULL,
    terms JSONB NOT NULL DEFAULT '{}'::jsonb,
    expires_at TIMESTAMPTZ NOT NULL
  );
`;

/** @param {(sql: string, params?: any[]) => Promise<any>} run */
export async function applyUpgradeSchema(run) {
  await run(UPGRADE_SCHEMA_SQL);
  await run(`UPDATE units SET sandbox_id = $1 WHERE id = ANY($2::text[]) AND sandbox_id IS NULL`, [LEGACY_DEMO_SANDBOX, LEGACY_DEMO_UNITS]);
  for (const l of SEED_LINKS) {
    const [a, b] = [l.codeA, l.codeB].sort();
    await run(
      `INSERT INTO part_links (category, part_a, part_b, relation, condition, source_title, source_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (part_a, part_b) DO NOTHING`,
      [l.category, a, b, l.relation, l.condition, l.sourceTitle, l.sourceUrl]
    );
  }
}
