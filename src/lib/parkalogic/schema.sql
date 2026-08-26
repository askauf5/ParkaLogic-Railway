-- Parkalogic Reporting System schema (SQLite port of the Postgres spec).
-- See "Parkalogic Reporting System — Query Logic and Business Rules" section 1.1.

CREATE TABLE IF NOT EXISTS garages (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/New_York',
  total_spaces INTEGER,
  monthly_spaces INTEGER,
  transient_spaces INTEGER,
  hotel_spaces INTEGER,
  burden_rate REAL NOT NULL DEFAULT 1.0,
  hotel_tax_rate REAL NOT NULL DEFAULT 0.0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Source registry: which upstream systems feed transactions_fact.
CREATE TABLE IF NOT EXISTS ingestion_sources (
  id TEXT PRIMARY KEY,          -- e.g. 'transactions_api' (GarageNet), 'parkingbase:acct-123'
  kind TEXT NOT NULL,           -- 'garagenet' | 'parkingbase'
  label TEXT NOT NULL,
  auto_sync INTEGER NOT NULL DEFAULT 1,
  last_synced_at TEXT
);

-- Source-scoped upstream garage identifiers -> internal garage UUIDs.
CREATE TABLE IF NOT EXISTS garage_identifiers (
  id TEXT PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garages(id),
  source_id TEXT NOT NULL REFERENCES ingestion_sources(id),
  upstream_identifier TEXT NOT NULL,
  UNIQUE(source_id, upstream_identifier)
);

-- Reversible reporting groups for garages representing one physical facility.
CREATE TABLE IF NOT EXISTS garage_links (
  id TEXT PRIMARY KEY,
  primary_garage_id TEXT NOT NULL REFERENCES garages(id),
  secondary_garage_id TEXT NOT NULL UNIQUE REFERENCES garages(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Normalized transaction fact table.
CREATE TABLE IF NOT EXISTS transactions_fact (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES ingestion_sources(id),
  source_key TEXT NOT NULL,          -- dedup identity, unique per source
  garage_id TEXT NOT NULL REFERENCES garages(id),
  business_date TEXT NOT NULL,       -- YYYY-MM-DD, business-day convention
  payment_bd_source TEXT NOT NULL,   -- business date the payment posts to
  entry_type TEXT NOT NULL,          -- 'transient_ticket' | 'monthly_ticket' | 'charge_ticket' | 'misc_ticket' | 'misc_account' | 'monthly_replacement'
  discount_name TEXT,                -- rate/discount label for transient tickets
  contract_type TEXT,                -- monthly contract type
  provider TEXT,                     -- online reservation provider name, if any
  payment_method TEXT NOT NULL,      -- 'cash' | 'credit_card' | 'charge'
  card_brand TEXT,                   -- 'visa' | 'mc' | 'amex' | 'discover' (raw, normalized at query time)
  is_cash INTEGER NOT NULL DEFAULT 0,
  is_credit_card INTEGER NOT NULL DEFAULT 0,
  is_charge INTEGER NOT NULL DEFAULT 0,
  total_amount TEXT NOT NULL DEFAULT '0.00',
  reservation_value TEXT,            -- customer-facing price for online bookings
  tax_amount TEXT NOT NULL DEFAULT '0.00',
  cc_fee_amount TEXT NOT NULL DEFAULT '0.00',
  tip_amount TEXT NOT NULL DEFAULT '0.00',
  is_void INTEGER NOT NULL DEFAULT 0,
  is_zero INTEGER NOT NULL DEFAULT 0,
  is_no_charge INTEGER NOT NULL DEFAULT 0,
  is_activity INTEGER NOT NULL DEFAULT 1,
  is_paid INTEGER NOT NULL DEFAULT 1,
  counts_as_revenue INTEGER NOT NULL DEFAULT 1,
  vehicle_type TEXT,                 -- STANDARD/REGULAR/NORMAL or oversize class
  account_number TEXT,               -- hotel account code, for charge tickets
  entry_timestamp_utc TEXT,          -- ISO datetime
  exit_timestamp_utc TEXT,
  payment_timestamp_utc TEXT,
  entry_date TEXT,                   -- raw fallback date
  exit_date TEXT,
  payment_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_txn_source_key ON transactions_fact(source_id, source_key);
CREATE INDEX IF NOT EXISTS ix_txn_garage_date ON transactions_fact(garage_id, business_date);
CREATE INDEX IF NOT EXISTS ix_txn_entry_type ON transactions_fact(entry_type);

-- Pre-computed daily rollup. One row = one garage on one business date.
CREATE TABLE IF NOT EXISTS shift_report_daily (
  garage_id TEXT NOT NULL REFERENCES garages(id),
  business_date TEXT NOT NULL,
  tickets_activity INTEGER NOT NULL DEFAULT 0,
  tickets_paid INTEGER NOT NULL DEFAULT 0,
  tickets_void INTEGER NOT NULL DEFAULT 0,
  tickets_zero INTEGER NOT NULL DEFAULT 0,
  tickets_no_charge INTEGER NOT NULL DEFAULT 0,
  tickets_transient INTEGER NOT NULL DEFAULT 0,
  tickets_monthly INTEGER NOT NULL DEFAULT 0,
  tickets_misc INTEGER NOT NULL DEFAULT 0,
  gross_revenue TEXT NOT NULL DEFAULT '0.00',
  net_revenue TEXT NOT NULL DEFAULT '0.00',
  gross_cash TEXT NOT NULL DEFAULT '0.00',
  gross_cc TEXT NOT NULL DEFAULT '0.00',
  gross_charge TEXT NOT NULL DEFAULT '0.00',
  tax_total TEXT NOT NULL DEFAULT '0.00',
  cc_fee_total TEXT NOT NULL DEFAULT '0.00',
  tips_total TEXT NOT NULL DEFAULT '0.00',
  business_rules_version INTEGER NOT NULL DEFAULT 1,
  computed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (garage_id, business_date)
);

-- Manually entered per-day payroll/operating expense.
CREATE TABLE IF NOT EXISTS garage_daily_expense (
  garage_id TEXT NOT NULL REFERENCES garages(id),
  business_date TEXT NOT NULL,
  payroll_hourly_rate REAL,
  payroll_hours REAL,
  payroll_total TEXT,
  operating_expenses TEXT,
  notes TEXT,
  PRIMARY KEY (garage_id, business_date)
);

-- Monthly revenue budget targets per garage, per source.
CREATE TABLE IF NOT EXISTS garage_budget_config (
  garage_id TEXT NOT NULL REFERENCES garages(id),
  month TEXT NOT NULL, -- YYYY-MM
  online_target TEXT,
  transient_target TEXT,
  monthly_target TEXT,
  hotel_target TEXT,
  total_target TEXT,
  online_gross_rate_target TEXT,
  online_net_rate_target TEXT,
  transient_gross_rate_target TEXT,
  transient_net_rate_target TEXT,
  monthly_gross_rate_target TEXT,
  monthly_net_rate_target TEXT,
  hotel_gross_rate_target TEXT,
  hotel_net_rate_target TEXT,
  PRIMARY KEY (garage_id, month)
);

-- Cash deposit records.
CREATE TABLE IF NOT EXISTS deposit_entries (
  id TEXT PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garages(id),
  business_date TEXT NOT NULL,
  deposited_amount TEXT NOT NULL DEFAULT '0.00',
  deposit_number TEXT,
  supervisor TEXT
);
CREATE INDEX IF NOT EXISTS ix_deposit_garage_date ON deposit_entries(garage_id, business_date);

-- Manual monthly-parker payment ledger (GarageNet garages + corrections).
CREATE TABLE IF NOT EXISTS monthly_parker_payments (
  id TEXT PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garages(id),
  payment_bd_source TEXT NOT NULL,
  parker_name TEXT,
  contract_type TEXT,
  amount TEXT NOT NULL DEFAULT '0.00',
  is_correction INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_mpp_garage_date ON monthly_parker_payments(garage_id, payment_bd_source);

-- Hotel account-code mappings.
CREATE TABLE IF NOT EXISTS hotels (
  id TEXT PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garages(id),
  account_number TEXT NOT NULL,
  hotel_name TEXT NOT NULL,
  contact_name TEXT,
  contact_email TEXT,
  billing_address_1 TEXT,
  billing_address_2 TEXT,
  billing_address_3 TEXT,
  payment_terms TEXT NOT NULL DEFAULT 'Net 30',
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE(garage_id, account_number)
);

-- Generated hotel invoice snapshots.
CREATE TABLE IF NOT EXISTS hotel_invoices (
  id TEXT PRIMARY KEY,
  hotel_id TEXT NOT NULL REFERENCES hotels(id),
  invoice_number TEXT NOT NULL UNIQUE,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  line_items_json TEXT NOT NULL, -- JSON array of {vehicleType, quantity(car_count), unitPrice, amount}
  car_count INTEGER NOT NULL,    -- legacy name; stores billable-day quantity total
  subtotal TEXT NOT NULL,
  total_due TEXT NOT NULL,
  terms TEXT NOT NULL DEFAULT 'Net 30',
  due_date TEXT,
  pdf_path TEXT,
  recipients_json TEXT,
  status TEXT NOT NULL DEFAULT 'draft', -- draft|sent|paid|unpaid
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
