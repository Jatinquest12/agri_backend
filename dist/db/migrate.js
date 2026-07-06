"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runMigrations = runMigrations;
const connection_1 = require("./connection");
const DDL = `
CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refresh_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_refresh_sessions_user ON refresh_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_active ON refresh_sessions(user_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS farms (
  id TEXT PRIMARY KEY,
  farmer_name TEXT NOT NULL,
  aadhaar_id TEXT NOT NULL,
  land_survey_number TEXT NOT NULL,
  crop_type TEXT NOT NULL,
  land_area_acres DOUBLE PRECISION NOT NULL,
  gps_lat DOUBLE PRECISION NOT NULL,
  gps_lon DOUBLE PRECISION NOT NULL,
  registry_polygon JSONB NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  metadata_hash TEXT NOT NULL,
  metadata_storage_ref TEXT NOT NULL,
  geojson_storage_ref TEXT NOT NULL,
  blockchain_tx_id TEXT NOT NULL,
  updated_at TIMESTAMPTZ,
  owner_user_id TEXT REFERENCES app_users(id) ON DELETE SET NULL,
  ownership_status TEXT,
  qr_token TEXT,
  boundary_geojson JSONB,
  metadata_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  geojson_object JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_farms_aadhaar ON farms(aadhaar_id);
CREATE INDEX IF NOT EXISTS idx_farms_survey ON farms(land_survey_number);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  actor_user_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  entry_hash TEXT NOT NULL,
  prev_entry_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_type ON audit_logs(type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON audit_logs(timestamp DESC);

CREATE TABLE IF NOT EXISTS ingestion_jobs (
  id TEXT PRIMARY KEY,
  farm_id TEXT NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_ref TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  payload JSONB,
  normalized_batch_id TEXT,
  error_message TEXT,
  next_retry_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_status ON ingestion_jobs(status);

CREATE TABLE IF NOT EXISTS notification_jobs (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  template TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  provider_message_id TEXT,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notification_jobs_status ON notification_jobs(status);

CREATE TABLE IF NOT EXISTS unified_proofs (
  id TEXT PRIMARY KEY,
  farm_id TEXT NOT NULL,
  content_hash TEXT NOT NULL UNIQUE,
  document JSONB NOT NULL,
  blockchain_tx_id TEXT,
  anchored_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_unified_proofs_farm ON unified_proofs(farm_id);
`;
async function runMigrations() {
    const pool = (0, connection_1.getPool)();
    await pool.query(DDL);
}
