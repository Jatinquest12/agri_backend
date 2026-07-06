"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.proofMvpService = exports.proofService = void 0;
const connection_1 = require("../../db/connection");
const proof_repository_1 = require("../../db/repositories/proof.repository");
const store_1 = require("../../data/store");
const crypto_1 = require("../../utils/crypto");
const blockchain_1 = require("../../utils/blockchain");
const farm_service_1 = require("../farms/farm.service");
const canonicalBody = (farmId) => {
    const farm = farm_service_1.farmService.getById(farmId);
    const created_at = new Date().toISOString();
    const assertions = [
        { key: "crop_type", value: farm.crop_type },
        { key: "land_area_acres", value: farm.land_area_acres },
        { key: "metadata_hash", value: farm.metadata_hash },
        { key: "registry_tx", value: farm.blockchain_tx_id },
    ];
    return {
        schema_version: "1.0",
        farm_id: farmId,
        created_at,
        assertions,
    };
};
const indexRecord = (record) => {
    store_1.store.unifiedProofsById.set(record.id, record);
    store_1.store.proofDocumentsByHash.set(record.content_hash, record.document);
};
const persistRecord = async (record) => {
    if ((0, connection_1.isDatabaseEnabled)()) {
        await proof_repository_1.proofRepository.insert(record);
    }
};
exports.proofService = {
    create(farmId) {
        const body = canonicalBody(farmId);
        const content_hash = (0, crypto_1.sha256)(JSON.stringify(body));
        const doc = { ...body, content_hash };
        const id = store_1.store.nextId("proof");
        const record = {
            id,
            farm_id: farmId,
            content_hash,
            document: doc,
            created_at: doc.created_at,
        };
        indexRecord(record);
        void persistRecord(record);
        return record;
    },
    getById(proofId) {
        const rec = store_1.store.unifiedProofsById.get(proofId) ??
            (() => {
                throw new Error("Proof not found.");
            })();
        return rec;
    },
    async getByIdAsync(proofId) {
        const mem = store_1.store.unifiedProofsById.get(proofId);
        if (mem)
            return mem;
        if ((0, connection_1.isDatabaseEnabled)()) {
            const row = await proof_repository_1.proofRepository.findById(proofId);
            if (row) {
                indexRecord(row);
                return row;
            }
        }
        throw new Error("Proof not found.");
    },
    getByHash(hash) {
        const doc = store_1.store.proofDocumentsByHash.get(hash);
        if (!doc) {
            throw new Error("Proof document not found for hash.");
        }
        return doc;
    },
    async anchor(proofIdOrHash) {
        let record = store_1.store.unifiedProofsById.get(proofIdOrHash) ??
            [...store_1.store.unifiedProofsById.values()].find((r) => r.content_hash === proofIdOrHash);
        if (!record && (0, connection_1.isDatabaseEnabled)()) {
            record =
                (await proof_repository_1.proofRepository.findById(proofIdOrHash)) ??
                    (await proof_repository_1.proofRepository.findByHash(proofIdOrHash)) ??
                    undefined;
            if (record)
                indexRecord(record);
        }
        if (!record) {
            throw new Error("Proof not found.");
        }
        const blockchain = await (0, blockchain_1.recordBlockchainTx)("anchorProof", {
            farm_id: record.farm_id,
            proof_hash: record.content_hash,
            schema_version: record.document.schema_version,
        });
        record.blockchain_tx_id = blockchain.tx_id;
        record.anchored_at = blockchain.timestamp;
        indexRecord(record);
        if ((0, connection_1.isDatabaseEnabled)()) {
            await proof_repository_1.proofRepository.updateAnchor(record.id, blockchain.tx_id, record.anchored_at);
        }
        return { record, blockchain };
    },
    async verify(params) {
        let record = null;
        let hash = params.hash;
        if (params.proof_id) {
            try {
                record = await this.getByIdAsync(params.proof_id);
                hash = record.content_hash;
            }
            catch {
                record = null;
            }
        }
        else if (hash) {
            const doc = store_1.store.proofDocumentsByHash.get(hash) ?? null;
            if (doc) {
                record =
                    [...store_1.store.unifiedProofsById.values()].find((r) => r.content_hash === hash) ?? null;
            }
        }
        const farmId = params.farm_id ?? record?.farm_id;
        if (!farmId || !hash) {
            throw new Error("farm_id and hash (or proof_id) required.");
        }
        const document = store_1.store.proofDocumentsByHash.get(hash) ?? null;
        const chain = await (0, blockchain_1.findProofHashOnChain)(farmId, hash);
        const docOk = document !== null && document.farm_id === farmId;
        return {
            verified: Boolean(chain) || docOk,
            proof_id: record?.id,
            chain: chain ?? null,
            document,
            record,
        };
    },
};
/** @deprecated use proofService — kept for existing imports */
exports.proofMvpService = {
    createDocument: (farmId) => exports.proofService.create(farmId).document,
    getByHash: (hash) => exports.proofService.getByHash(hash),
    anchor: async (hash) => {
        const r = await exports.proofService.anchor(hash);
        return { document: r.record.document, blockchain: r.blockchain };
    },
    verify: (farmId, hash) => exports.proofService.verify({ farm_id: farmId, hash }),
};
