/**
 * Company approval schema. Safe to run repeatedly.
 *
 * Units that already exist default to 'approved' so nothing breaks on upgrade;
 * new signups are inserted explicitly as 'pending' by the signup route.
 */
export const APPROVAL_SCHEMA_SQL = `
  ALTER TABLE units ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('pending', 'approved', 'denied'));
  ALTER TABLE units ADD COLUMN IF NOT EXISTS email TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS reg_type TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS reg_number TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS doc_path TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS auto_checks JSONB;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS decision_reason TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS reapply_after TIMESTAMPTZ;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS reapply_count INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

  -- Structured, verified address (companies anywhere in India)
  ALTER TABLE units ADD COLUMN IF NOT EXISTS address_line TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS city TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS state TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS district TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS pincode TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS geo_precision TEXT;
  ALTER TABLE units ADD COLUMN IF NOT EXISTS address_check JSONB;

  CREATE INDEX IF NOT EXISTS idx_units_approval_status ON units(approval_status);
  CREATE INDEX IF NOT EXISTS idx_units_reg_number ON units(UPPER(reg_number));

  CREATE TABLE IF NOT EXISTS admins (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS verification_log (
    id BIGSERIAL PRIMARY KEY,
    unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    actor TEXT,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_verification_log_unit ON verification_log(unit_id, created_at);
`;
