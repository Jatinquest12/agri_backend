"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.poaService = void 0;
const store_1 = require("../../data/store");
const blockchain_1 = require("../../utils/blockchain");
const crypto_1 = require("../../utils/crypto");
const farm_service_1 = require("../farms/farm.service");
const monitoring_service_1 = require("../monitoring/monitoring.service");
const pushItem = (map, key, value) => {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
};
exports.poaService = {
    async generate(farmId) {
        farm_service_1.farmService.getById(farmId);
        const aiOutput = monitoring_service_1.monitoringService.getLatestAiOutput(farmId);
        if (!aiOutput) {
            throw new Error("AI output required before generating proof object.");
        }
        const proofObject = {
            farm_id: farmId,
            crop_type: aiOutput.crop_type,
            health_score: aiOutput.health_score,
            yield_prediction: aiOutput.predicted_yield,
            timestamp: new Date().toISOString(),
            ai_confidence: aiOutput.confidence_score,
            data_sources_hash: aiOutput.data_sources_hash,
        };
        const proofHash = (0, crypto_1.sha256)(JSON.stringify(proofObject));
        const proofId = recordId(farmId);
        const ipfsCid = (0, crypto_1.shortToken)("ipfs");
        const blockchainTx = await (0, blockchain_1.recordBlockchainTx)("storeProof", {
            proof_id: proofId,
            farm_id: farmId,
            proof_hash: proofHash,
            model_version: `poa-ai-${proofObject.health_score}-${proofObject.crop_type}`,
            ai_confidence: proofObject.ai_confidence,
            data_sources_hash: proofObject.data_sources_hash,
            proof_uri: `ipfs://${ipfsCid}`,
        });
        const record = {
            id: store_1.store.nextId("proof"),
            farm_id: farmId,
            proof_hash: proofHash,
            proof_object: proofObject,
            db_ref: `postgres://proof_records/${farmId}/${(0, crypto_1.shortToken)("proof")}`,
            ipfs_cid: ipfsCid,
            blockchain_tx_id: blockchainTx.tx_id,
            created_at: new Date().toISOString(),
        };
        pushItem(store_1.store.proofRecords, farmId, record);
        return record;
    },
    getLatest(farmId) {
        farm_service_1.farmService.getById(farmId);
        return (0, store_1.getLatest)(store_1.store.proofRecords.get(farmId));
    },
};
const recordId = (farmId) => `proof-${farmId}-${Date.now()}`;
