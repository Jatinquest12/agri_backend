import type {
  AIOutput,
  AppUser,
  AuditLogEntry,
  BlockchainTransaction,
  CreditProfile,
  Farm,
  FileAsset,
  FileVersionRecord,
  IngestionJob,
  InsuranceClaimEvent,
  MarketplaceRecord,
  NormalizedFarmData,
  NotificationJob,
  ProofDocumentV1,
  ProofRecord,
  UnifiedProofRecord,
  RawIngestionRecord,
  RefreshSession,
} from "../types/domain";

const counters = {
  farm: 0,
  ingestion: 0,
  batch: 0,
  ai: 0,
  proof: 0,
  claim: 0,
  credit: 0,
  product: 0,
  tx: 0,
  user: 0,
  session: 0,
  audit: 0,
  file: 0,
  notif: 0,
  ingestJob: 0,
  upload: 0,
};

const nextId = (kind: keyof typeof counters): string => {
  counters[kind] += 1;
  return `${kind}-${String(counters[kind]).padStart(5, "0")}`;
};

export const store = {
  farms: new Map<string, Farm>(),
  farmsByFarmerId: new Map<string, string[]>(),
  postgresFarmMetadata: new Map<string, Record<string, unknown>>(),
  objectStorageGeoJson: new Map<string, Record<string, unknown>>(),
  rawIngestion: new Map<string, RawIngestionRecord[]>(),
  normalizedBatches: new Map<string, NormalizedFarmData[]>(),
  aiOutputs: new Map<string, AIOutput[]>(),
  proofRecords: new Map<string, ProofRecord[]>(),
  claims: new Map<string, InsuranceClaimEvent[]>(),
  creditProfilesByFarmer: new Map<string, CreditProfile[]>(),
  marketplaceByFarm: new Map<string, MarketplaceRecord[]>(),
  marketplaceByToken: new Map<string, MarketplaceRecord>(),
  blockchainLedger: new Map<string, BlockchainTransaction>(),
  /** MVP: identity & sessions */
  usersById: new Map<string, AppUser>(),
  usersByPhone: new Map<string, string>(),
  otpChallenges: new Map<
    string,
    { codeHash: string; expiresAt: number; attempts: number }
  >(),
  refreshSessionsById: new Map<string, RefreshSession>(),
  revokedRefreshSessionIds: new Set<string>(),
  /** Append-only audit chain (in-memory MVP) */
  auditLogs: [] as AuditLogEntry[],
  lastAuditEntryHash: undefined as string | undefined,
  /** Ingestion queue (job ids FIFO) */
  ingestionQueue: [] as string[],
  ingestionJobs: new Map<string, IngestionJob>(),
  ingestionPayloads: new Map<string, Record<string, unknown>>(),
  /** Notifications outbox */
  notificationJobs: new Map<string, NotificationJob>(),
  notificationQueue: [] as string[],
  /** File assets + encrypted versions */
  fileAssets: new Map<string, FileAsset>(),
  fileVersionsByAssetId: new Map<string, FileVersionRecord[]>(),
  pendingUploadTickets: new Map<
    string,
    {
      asset_id: string;
      owner_user_id: string;
      expires_at: string;
      logical_name: string;
      mime_type: string;
    }
  >(),
  /** Proof document registry by content hash */
  proofDocumentsByHash: new Map<string, ProofDocumentV1>(),
  /** Unified proof records by id */
  unifiedProofsById: new Map<string, UnifiedProofRecord>(),
  nextId,
};

export const getLatest = <T>(items: T[] | undefined): T | undefined => {
  if (!items || items.length === 0) {
    return undefined;
  }

  return items[items.length - 1];
};
