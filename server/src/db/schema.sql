-- SpareLink Phase 1 Core Schema (Neon Postgres)

CREATE TABLE IF NOT EXISTS units (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  name TEXT NOT NULL,
  unit_type TEXT NOT NULL DEFAULT 'factory' CHECK (unit_type IN ('factory', 'dealer', 'repair_shop')),
  cluster_id TEXT NOT NULL DEFAULT 'midc-nagpur',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  address TEXT,
  phone TEXT,
  telegram_chat_id TEXT,
  trust_score INTEGER NOT NULL DEFAULT 80,
  credits INTEGER NOT NULL DEFAULT 0,
  hourly_downtime_cost INTEGER NOT NULL DEFAULT 15000,
  machines JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  username TEXT UNIQUE,
  password_hash TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_users_unit_id ON users(unit_id);

CREATE TABLE IF NOT EXISTS stock_items (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  raw_text TEXT NOT NULL,
  cleaned_name TEXT NOT NULL,
  category TEXT,
  part_code TEXT,
  dimensions TEXT,
  variant TEXT,
  brand TEXT,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit_measure TEXT NOT NULL DEFAULT 'pcs',
  shared BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_items_unit_id ON stock_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_stock_items_part_code ON stock_items(part_code);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  requester_unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  machine_name TEXT,
  raw_query TEXT NOT NULL,
  normalized_part_key JSONB,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'matched', 'confirmed', 'handed_over', 'line_running', 'cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_requests_requester_unit_id ON requests(requester_unit_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);

CREATE TABLE IF NOT EXISTS wave_alerts (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  holder_unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  wave_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'sent'
    CHECK (status IN ('sent', 'seen', 'yes', 'partial', 'no', 'expired')),
  offered_terms JSONB,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wave_alerts_request_id ON wave_alerts(request_id);
CREATE INDEX IF NOT EXISTS idx_wave_alerts_holder_unit_id ON wave_alerts(holder_unit_id);

CREATE TABLE IF NOT EXISTS handovers (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests(id) ON DELETE CASCADE,
  winning_holder_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  stock_item_id TEXT REFERENCES stock_items(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  terms JSONB,
  pickup_code_hash TEXT NOT NULL,
  wrong_attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'awaiting_pickup'
    CHECK (status IN ('awaiting_pickup', 'handed_over', 'line_running')),
  downtime_min INTEGER,
  cost_saved INTEGER,
  verified_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loans (
  id TEXT PRIMARY KEY,
  handover_id TEXT NOT NULL REFERENCES handovers(id) ON DELETE CASCADE,
  lender_unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  borrower_unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  part_name TEXT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  type TEXT NOT NULL CHECK (type IN ('lend', 'sell')),
  due_date TIMESTAMPTZ,
  agreed_price INTEGER NOT NULL DEFAULT 0,
  lending_fee INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'due_soon', 'overdue', 'settled')),
  settled_at TIMESTAMPTZ,
  last_reminded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loans_lender_unit_id ON loans(lender_unit_id);
CREATE INDEX IF NOT EXISTS idx_loans_borrower_unit_id ON loans(borrower_unit_id);
CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status);

ALTER TABLE loans ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMPTZ;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS dispute_reason TEXT;
