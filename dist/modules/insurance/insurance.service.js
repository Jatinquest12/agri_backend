"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.insuranceService = void 0;
const store_1 = require("../../data/store");
const blockchain_1 = require("../../utils/blockchain");
const farm_service_1 = require("../farms/farm.service");
const monitoring_service_1 = require("../monitoring/monitoring.service");
const poa_service_1 = require("../poa/poa.service");
const pushItem = (map, key, value) => {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
};
exports.insuranceService = {
    async evaluate(farmId, threshold = 45) {
        const farm = farm_service_1.farmService.getById(farmId);
        const aiOutput = monitoring_service_1.monitoringService.getLatestAiOutput(farmId);
        const satellite = monitoring_service_1.monitoringService.getLatestSourceData(farmId, "satellite");
        const weather = monitoring_service_1.monitoringService.getLatestSourceData(farmId, "weather");
        if (!aiOutput) {
            throw new Error("AI insight required before insurance evaluation.");
        }
        const satelliteNdvi = typeof satellite?.payload.ndvi_index === "number"
            ? satellite.payload.ndvi_index
            : undefined;
        const rainfall = typeof weather?.payload.rainfall === "number" ? weather.payload.rainfall : undefined;
        const satelliteCrossCheck = typeof satelliteNdvi === "number" && satelliteNdvi < 0.35;
        const weatherCrossCheck = typeof rainfall === "number" && (rainfall < 8 || rainfall > 120);
        const triggered = (aiOutput.health_score < threshold || aiOutput.anomaly_flag) &&
            satelliteCrossCheck &&
            weatherCrossCheck;
        const baselineYield = farm.land_area_acres * 4;
        const yieldLossRatio = clamp((baselineYield - aiOutput.predicted_yield) / (baselineYield || 1), 0, 1);
        const payoutAmount = triggered
            ? Math.round(yieldLossRatio * farm.land_area_acres * 28000)
            : 0;
        const latestProof = poa_service_1.poaService.getLatest(farmId) ?? (await poa_service_1.poaService.generate(farmId));
        const blockchainTx = triggered
            ? await (0, blockchain_1.recordBlockchainTx)("triggerClaim", {
                claim_id: `claim-${farmId}-${Date.now()}`,
                farm_id: farmId,
                proof_hash: latestProof.proof_hash,
                triggered_by: "ai-engine",
                payout_amount: String(payoutAmount),
            })
            : undefined;
        const claim = {
            id: store_1.store.nextId("claim"),
            farm_id: farmId,
            proof_hash: latestProof.proof_hash,
            triggered,
            reason: triggered
                ? `Anomaly confirmed by satellite and weather cross-checks. Health score ${aiOutput.health_score}.`
                : "Claim not triggered because cross-validation conditions were not met.",
            payout_amount: payoutAmount,
            payment_mode: "direct_bank_transfer",
            validation: {
                satellite_cross_check: satelliteCrossCheck,
                weather_cross_check: weatherCrossCheck,
            },
            blockchain_tx_id: blockchainTx?.tx_id,
            created_at: new Date().toISOString(),
        };
        pushItem(store_1.store.claims, farmId, claim);
        return claim;
    },
    listByFarm(farmId) {
        farm_service_1.farmService.getById(farmId);
        return store_1.store.claims.get(farmId) ?? [];
    },
    listAll() {
        return Array.from(store_1.store.claims.values()).flat();
    },
    latestByFarm(farmId) {
        farm_service_1.farmService.getById(farmId);
        return (0, store_1.getLatest)(store_1.store.claims.get(farmId));
    },
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
