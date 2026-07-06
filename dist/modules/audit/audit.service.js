"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditService = void 0;
exports.signDownloadUrl = signDownloadUrl;
exports.verifyDownloadUrl = verifyDownloadUrl;
const crypto_1 = require("crypto");
const connection_1 = require("../../db/connection");
const audit_repository_1 = require("../../db/repositories/audit.repository");
const store_1 = require("../../data/store");
const crypto_2 = require("../../utils/crypto");
const persistEntry = async (entry) => {
    if ((0, connection_1.isDatabaseEnabled)()) {
        await audit_repository_1.auditRepository.insert(entry);
    }
};
exports.auditService = {
    append(params) {
        const id = store_1.store.nextId("audit");
        const timestamp = new Date().toISOString();
        const metadata = params.metadata ?? {};
        const prev = store_1.store.lastAuditEntryHash;
        const canonical = JSON.stringify({
            id,
            type: params.type,
            timestamp,
            action: params.action,
            resource: params.resource,
            actor_user_id: params.actor_user_id,
            actor_role: params.actor_role,
            metadata,
            prev,
        });
        const entry_hash = (0, crypto_2.sha256)(canonical);
        const entry = {
            id,
            type: params.type,
            timestamp,
            action: params.action,
            resource: params.resource,
            actor_user_id: params.actor_user_id,
            actor_role: params.actor_role,
            metadata,
            entry_hash,
            prev_entry_hash: prev,
        };
        store_1.store.auditLogs.push(entry);
        store_1.store.lastAuditEntryHash = entry_hash;
        void persistEntry(entry);
        return entry;
    },
    appendCompliance(action, metadata, actor) {
        return this.append({
            type: "compliance",
            action,
            metadata,
            actor_user_id: actor?.user_id,
            actor_role: actor?.role,
            resource: "compliance",
        });
    },
    async list(params) {
        const limit = Math.min(params?.limit ?? 200, 1000);
        if ((0, connection_1.isDatabaseEnabled)()) {
            return audit_repository_1.auditRepository.list({ type: params?.type, limit });
        }
        let rows = [...store_1.store.auditLogs];
        if (params?.type) {
            rows = rows.filter((r) => r.type === params.type);
        }
        return rows.slice(-limit).reverse();
    },
    async hydrateFromDatabase() {
        if (!(0, connection_1.isDatabaseEnabled)())
            return;
        const { entries, lastHash } = await audit_repository_1.auditRepository.hydrateTail(2000);
        store_1.store.auditLogs.length = 0;
        store_1.store.auditLogs.push(...entries);
        store_1.store.lastAuditEntryHash = lastHash;
    },
};
function signDownloadUrl(path, expiresAtSec) {
    const secret = process.env.JWT_SECRET ?? "dev-only-change-me-in-production";
    const payload = `${path}|${expiresAtSec}`;
    const sig = (0, crypto_1.createHmac)("sha256", secret).update(payload).digest("base64url");
    return sig;
}
function verifyDownloadUrl(path, expiresAtSec, sig) {
    const expected = signDownloadUrl(path, expiresAtSec);
    try {
        return (expected.length === sig.length &&
            (0, crypto_1.timingSafeEqual)(Buffer.from(expected), Buffer.from(sig)));
    }
    catch {
        return false;
    }
}
