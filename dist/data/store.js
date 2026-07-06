"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLatest = exports.store = void 0;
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
const nextId = (kind) => {
    counters[kind] += 1;
    return `${kind}-${String(counters[kind]).padStart(5, "0")}`;
};
exports.store = {
    farms: new Map(),
    farmsByFarmerId: new Map(),
    postgresFarmMetadata: new Map(),
    objectStorageGeoJson: new Map(),
    rawIngestion: new Map(),
    normalizedBatches: new Map(),
    aiOutputs: new Map(),
    proofRecords: new Map(),
    claims: new Map(),
    creditProfilesByFarmer: new Map(),
    marketplaceByFarm: new Map(),
    marketplaceByToken: new Map(),
    blockchainLedger: new Map(),
    /** MVP: identity & sessions */
    usersById: new Map(),
    usersByPhone: new Map(),
    otpChallenges: new Map(),
    refreshSessionsById: new Map(),
    revokedRefreshSessionIds: new Set(),
    /** Append-only audit chain (in-memory MVP) */
    auditLogs: [],
    lastAuditEntryHash: undefined,
    /** Ingestion queue (job ids FIFO) */
    ingestionQueue: [],
    ingestionJobs: new Map(),
    /** Notifications outbox */
    notificationJobs: new Map(),
    notificationQueue: [],
    /** File assets + encrypted versions */
    fileAssets: new Map(),
    fileVersionsByAssetId: new Map(),
    pendingUploadTickets: new Map(),
    /** Proof document registry by content hash */
    proofDocumentsByHash: new Map(),
    /** Unified proof records by id */
    unifiedProofsById: new Map(),
    nextId,
};
const getLatest = (items) => {
    if (!items || items.length === 0) {
        return undefined;
    }
    return items[items.length - 1];
};
exports.getLatest = getLatest;
