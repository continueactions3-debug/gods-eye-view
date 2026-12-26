-- DYNAMIC ECOSYSTEM LOGISTICS (DEL) v1.0 — SQLite staging schema
-- This database is a new staging artifact. It does not modify HUB PALU V3.0.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS source_registry (
  source_id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  source_type TEXT,
  source_ref TEXT,
  access_status TEXT CHECK(access_status IN ('PUBLIC','PUBLIC_PAGE_LIMITED','LOCAL_FILE','AUTH_REQUIRED','PAID','UNKNOWN')),
  cost_approved INTEGER NOT NULL DEFAULT 0 CHECK(cost_approved IN (0,1)),
  checked_at TEXT,
  notes TEXT
);
CREATE TABLE IF NOT EXISTS port_master (
  port_id TEXT PRIMARY KEY,
  unlocode TEXT UNIQUE,
  provider_terminal_code TEXT,
  port_name TEXT NOT NULL,
  country TEXT NOT NULL,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','PENDING','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS port_coordinate_candidate (
  candidate_id TEXT PRIMARY KEY,
  port_id TEXT REFERENCES port_master(port_id),
  lat REAL CHECK(lat BETWEEN -90 AND 90),
  lon REAL CHECK(lon BETWEEN -180 AND 180),
  coord_method TEXT,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','PENDING','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT,
  CHECK (
    evidence_class <> 'VERIFIED'
    OR (
      verification_status = 'CONFIRMED'
      AND source_id IS NOT NULL
      AND source_ref IS NOT NULL
      AND observed_at IS NOT NULL
    )
  )
);
CREATE TABLE IF NOT EXISTS vessel_master (
  vessel_uid TEXT PRIMARY KEY,
  imo_number TEXT,
  vessel_name_raw TEXT,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','PENDING','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT,
  notes TEXT,
  CHECK(imo_number IS NULL OR (length(imo_number)=7 AND imo_number NOT GLOB '*[^0-9]*'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_confirmed_imo ON vessel_master(imo_number) WHERE imo_number IS NOT NULL AND verification_status='CONFIRMED';
CREATE TABLE IF NOT EXISTS voyage_schedule (
  voyage_uid TEXT PRIMARY KEY,
  sc_no TEXT,
  carrier TEXT,
  vessel_name_raw TEXT,
  imo_as_reported TEXT,
  closing_date TEXT,
  etd_schedule TEXT,
  eta_schedule TEXT,
  planned_container_count INTEGER,
  actual_container_count INTEGER,
  route_as_reported TEXT,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','SCHEDULE_REPORTED','PENDING','PENDING_CONFLICT','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT,
  notes TEXT
);
CREATE TRIGGER IF NOT EXISTS voyage_schedule_reject_hold_sc_insert
BEFORE INSERT ON voyage_schedule
WHEN NEW.sc_no IN ('SC80', 'SC84')
BEGIN
  SELECT RAISE(ABORT, 'SC80/SC84 are HOLD and cannot enter staging');
END;
CREATE TRIGGER IF NOT EXISTS voyage_schedule_reject_hold_sc_update
BEFORE UPDATE ON voyage_schedule
WHEN NEW.sc_no IN ('SC80', 'SC84')
BEGIN
  SELECT RAISE(ABORT, 'SC80/SC84 are HOLD and cannot enter staging');
END;
CREATE TABLE IF NOT EXISTS container (
  container_uid TEXT PRIMARY KEY,
  container_no TEXT UNIQUE,
  container_no_raw TEXT,
  iso6346_valid INTEGER CHECK(iso6346_valid IN (0,1)),
  seal_no TEXT,
  stuffing_date TEXT,
  cabinet_status_raw TEXT,
  forwarder TEXT,
  warehouse_cv_ref TEXT,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','PENDING','PENDING_SOURCE_DOCUMENT','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS voyage_container_link (
  link_uid TEXT PRIMARY KEY,
  voyage_uid TEXT REFERENCES voyage_schedule(voyage_uid),
  container_uid TEXT REFERENCES container(container_uid),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  UNIQUE(voyage_uid,container_uid)
);
CREATE TABLE IF NOT EXISTS warehouse_daily (
  record_uid TEXT PRIMARY KEY,
  record_date TEXT NOT NULL,
  supplier_name TEXT,
  qty_kg REAL,
  daily_total_kg REAL,
  plan_kg REAL,
  actual_kg REAL,
  variance_kg REAL,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','PENDING','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS cv_stock_summary (
  record_uid TEXT PRIMARY KEY,
  cv_code TEXT NOT NULL,
  stok_in_kg REAL,
  loading_kg REAL,
  reject_kg REAL,
  move_kg REAL,
  lost_kg REAL,
  lost_pct REAL,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','PENDING','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS supplier_kpi_summary (
  record_uid TEXT PRIMARY KEY,
  supplier_count INTEGER,
  total_stok_in_kg REAL,
  scope_note TEXT,
  evidence_class TEXT NOT NULL CHECK(evidence_class IN ('VERIFIED','REPORTED','ESTIMATED','UNKNOWN')),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('CONFIRMED','PENDING','CONFLICTED','REJECTED','UNKNOWN')),
  source_id TEXT REFERENCES source_registry(source_id),
  source_ref TEXT,
  observed_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS data_conflict (
  conflict_id TEXT PRIMARY KEY,
  severity TEXT,
  conflict_type TEXT,
  entity_key TEXT,
  source_a TEXT,
  source_b TEXT,
  description TEXT,
  recommended_action TEXT,
  status TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS audit_log (
  audit_id TEXT PRIMARY KEY,
  timestamp_utc TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  payload_json TEXT,
  prev_hash TEXT NOT NULL,
  row_hash TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_log BEGIN
  SELECT RAISE(ABORT,'audit_log is append-only');
END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_log BEGIN
  SELECT RAISE(ABORT,'audit_log is append-only');
END;
CREATE TABLE IF NOT EXISTS ingest_reject (
  reject_id TEXT PRIMARY KEY,
  timestamp_utc TEXT NOT NULL,
  entity_type TEXT,
  payload_json TEXT,
  reasons TEXT
);
CREATE TABLE IF NOT EXISTS phase4_staging_record (
  composite_key TEXT PRIMARY KEY,
  record_uid TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('CREATED','IDEMPOTENT','CONFLICT','HOLD','REJECTED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
