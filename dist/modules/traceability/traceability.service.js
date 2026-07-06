"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.traceabilityService = void 0;
const store_1 = require("../../data/store");
const blockchain_1 = require("../../utils/blockchain");
const crypto_1 = require("../../utils/crypto");
const farm_service_1 = require("../farms/farm.service");
const poa_service_1 = require("../poa/poa.service");
const pushItem = (map, key, value) => {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
};
exports.traceabilityService = {
    tagProduct(farmId, input) {
        const farm = farm_service_1.farmService.getById(farmId);
        const proof = poa_service_1.poaService.getLatest(farmId);
        if (!proof) {
            throw new Error("Generate proof before creating marketplace QR token.");
        }
        const record = {
            id: store_1.store.nextId("product"),
            farm_id: farmId,
            product_name: input.product_name,
            batch_number: input.batch_number,
            qr_token: (0, crypto_1.shortToken)("qr"),
            proof_hash: proof.proof_hash,
            crop_origin: `${farm.land_survey_number} (${farm.farmer_name})`,
            quality_score: proof.proof_object.health_score,
            created_at: new Date().toISOString(),
        };
        pushItem(store_1.store.marketplaceByFarm, farmId, record);
        store_1.store.marketplaceByToken.set(record.qr_token, record);
        return record;
    },
    latestByFarm(farmId) {
        farm_service_1.farmService.getById(farmId);
        return (0, store_1.getLatest)(store_1.store.marketplaceByFarm.get(farmId));
    },
    async verifyByToken(token) {
        const record = store_1.store.marketplaceByToken.get(token);
        if (!record) {
            return undefined;
        }
        const chainTx = await (0, blockchain_1.findProofHashOnChain)(record.farm_id, record.proof_hash);
        return {
            valid: Boolean(chainTx),
            qr_token: token,
            crop_origin: record.crop_origin,
            quality_score: record.quality_score,
            proof_hash: record.proof_hash,
            blockchain_tx_id: chainTx?.tx_id,
            record,
        };
    },
};
