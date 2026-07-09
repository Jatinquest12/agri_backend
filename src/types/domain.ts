export type CropType = "wheat" | "rice" | "cotton" | "maize" | "sugarcane";
export type FarmStatus = "verified" | "rejected";
export type SourceType = "iot" | "satellite" | "weather";
export type RiskLevel = "low" | "medium" | "high";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface PolygonPoint {
  lat: number;
  lon: number;
}

export interface Farm {
  id: string;
  farmer_name: string;
  aadhaar_id: string;
  land_survey_number: string;
  crop_type: CropType;
  land_area_acres: number;
  gps: Coordinates;
  registry_polygon: PolygonPoint[];
  status: FarmStatus;
  created_at: string;
  metadata_hash: string;
  metadata_storage_ref: string;
  geojson_storage_ref: string;
  blockchain_tx_id: string;
  /** MVP ownership / workflow */
  updated_at?: string;
  owner_user_id?: string;
  ownership_status?: FarmOwnershipStatus;
  /** Latest verification QR payload token */
  qr_token?: string;
  /** Optional boundary override (GeoJSON Feature) */
  boundary_geojson?: GeoJSONPolygonFeature;
  /** Bhuvan LULC district code (4 digits: state + district, e.g. 2301) */
  district_code?: string;
  /** Bhuvan LULC state code (e.g. TS, AP) */
  state_code?: string;
}

export type FarmOwnershipStatus =
  | "draft"
  | "pending_registry"
  | "verified"
  | "rejected";

export type GeoJSONPolygonFeature = {
  type: "Feature";
  geometry: {
    type: "Polygon";
    coordinates: number[][][];
  };
  properties?: Record<string, string | number | boolean>;
};

export type UserRole = "farmer" | "admin" | "agronomist";

export interface AppUser {
  id: string;
  phone: string;
  role: UserRole;
  name?: string;
  created_at: string;
}

export interface RefreshSession {
  id: string;
  user_id: string;
  expires_at: string;
  created_at: string;
}

export type AuditEventType =
  | "api"
  | "blockchain"
  | "user_activity"
  | "security"
  | "compliance";

export interface AuditLogEntry {
  id: string;
  type: AuditEventType;
  timestamp: string;
  actor_user_id?: string;
  actor_role?: UserRole;
  action: string;
  resource?: string;
  metadata: Record<string, string | number | boolean>;
  /** Content hash for tamper-evident local chain */
  entry_hash: string;
  prev_entry_hash?: string;
}

export type IngestionSource = "satellite" | "weather" | "manual_image";

export type IngestionJobStatus = "queued" | "processing" | "completed" | "failed";

export interface IngestionJob {
  id: string;
  farm_id: string;
  source: IngestionSource;
  status: IngestionJobStatus;
  payload_ref: string;
  payload_hash: string;
  normalized_batch_id?: string;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

export type NotificationChannel = "sms" | "email" | "push";

export type NotificationJobStatus =
  | "queued"
  | "processing"
  | "sent"
  | "failed";

export interface NotificationJob {
  id: string;
  channel: NotificationChannel;
  to: string;
  template: string;
  body: string;
  status: NotificationJobStatus;
  provider_message_id?: string;
  created_at: string;
  sent_at?: string;
  attempts?: number;
  max_attempts?: number;
  next_retry_at?: string;
  last_error?: string;
}

/** Unified proof record (MVP + PoA surface) */
export interface UnifiedProofRecord {
  id: string;
  farm_id: string;
  content_hash: string;
  document: ProofDocumentV1;
  created_at: string;
  blockchain_tx_id?: string;
  anchored_at?: string;
}

export type FileLifecycleState = "active" | "archived" | "deleted";

export interface FileAsset {
  id: string;
  owner_user_id: string;
  logical_name: string;
  mime_type: string;
  latest_version: number;
  lifecycle: FileLifecycleState;
  created_at: string;
  updated_at: string;
}

export interface FileVersionRecord {
  version: number;
  storage_key: string;
  ciphertext_hex: string;
  iv_hex: string;
  auth_tag_hex: string;
  content_hash: string;
  size_bytes: number;
  created_at: string;
}

export interface SignedUploadTicket {
  upload_id: string;
  asset_id: string;
  url: string;
  method: "PUT" | "POST";
  headers: Record<string, string>;
  expires_at: string;
}

export interface ProofDocumentV1 {
  schema_version: "1.0";
  farm_id: string;
  created_at: string;
  assertions: { key: string; value: string | number | boolean }[];
  /** SHA-256 of canonical JSON without this field */
  content_hash: string;
}

export interface GovtRegistryRecord {
  survey_number: string;
  owner_aadhaar_id: string;
  polygon: PolygonPoint[];
}

export interface RawIngestionRecord {
  id: string;
  farm_id: string;
  source: SourceType;
  topic: string;
  payload: Record<string, number | string | boolean>;
  timestamp: string;
  data_lake_uri: string;
}

export interface NormalizedFarmData {
  id: string;
  farm_id: string;
  timestamp: string;
  soil_moisture: number;
  temperature: number;
  ndvi_index: number;
  rainfall: number;
}

export interface AIOutput {
  id: string;
  farm_id: string;
  crop_type: CropType;
  growth_stage: "germination" | "vegetative" | "flowering" | "maturity";
  health_score: number;
  predicted_yield: number;
  anomaly_flag: boolean;
  confidence_score: number;
  timestamp: string;
  data_sources_hash: string;
}

export interface ProofObject {
  farm_id: string;
  crop_type: CropType;
  health_score: number;
  yield_prediction: number;
  timestamp: string;
  ai_confidence: number;
  data_sources_hash: string;
}

export interface ProofRecord {
  id: string;
  farm_id: string;
  proof_hash: string;
  proof_object: ProofObject;
  db_ref: string;
  ipfs_cid: string;
  blockchain_tx_id: string;
  created_at: string;
}

export interface InsuranceClaimEvent {
  id: string;
  farm_id: string;
  proof_hash?: string;
  triggered: boolean;
  reason: string;
  payout_amount: number;
  payment_mode: "direct_bank_transfer" | "wallet";
  validation: {
    satellite_cross_check: boolean;
    weather_cross_check: boolean;
  };
  blockchain_tx_id?: string;
  created_at: string;
}

export interface CreditProfile {
  id: string;
  farmer_id: string;
  credit_score: number;
  recommended_loan: number;
  risk_level: RiskLevel;
  proof_count_used: number;
  generated_at: string;
  /** Fabric ledger snapshot ID if anchored on-chain */
  blockchain_snapshot_id?: string;
}

export interface MarketplaceRecord {
  id: string;
  farm_id: string;
  product_name: string;
  batch_number: string;
  qr_token: string;
  proof_hash: string;
  crop_origin: string;
  quality_score: number;
  created_at: string;
}

export interface BlockchainTransaction {
  tx_id: string;
  contract_method:
    | "createFarm"
    | "storeProof"
    | "triggerClaim"
    | "validateClaim"
    | "releasePayout"
    | "disputeClaim"
    | "anchorAudit"
    | "anchorProof"
    | "anchorBatch"
    | "computeScore"
    | "recordLoanEvent"
    | "mintToken"
    | "transferToken"
    | "claimTransfer"
    | "recallToken";
  payload: Record<string, string | number | boolean>;
  timestamp: string;
}

// ── Marketplace ────────────────────────────────────────────────────────────

export type TokenStatus = "ACTIVE" | "LOCKED" | "RECALLED";

export interface CommodityTokenRecord {
  token_id: string;
  farm_id: string;
  harvest_ref: string;
  batch_hash: string;
  owner_did_hash: string;
  status: TokenStatus;
  qr_code_ref: string;
  minted_at: string;
  updated_at: string;
  last_tx_id: string;
  /** Local tracking */
  blockchain_tx_id?: string;
}

// ── Insurance on-chain ─────────────────────────────────────────────────────

export type ClaimStatus = "PENDING" | "VALIDATED" | "PAID" | "DISPUTED";

export interface InsuranceClaimOnChain {
  claim_id: string;
  farm_id: string;
  anomaly_event_ref: string;
  status: ClaimStatus;
  oracle_1_validated: boolean;
  oracle_2_validated: boolean;
  payout_amount: string;
  dispute_reason?: string;
  created_at: string;
  updated_at: string;
  last_tx_id: string;
}
