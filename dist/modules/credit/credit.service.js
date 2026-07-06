"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.creditService = void 0;
const store_1 = require("../../data/store");
const farm_service_1 = require("../farms/farm.service");
const insurance_service_1 = require("../insurance/insurance.service");
const pushItem = (map, key, value) => {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
};
const toRiskLevel = (score) => {
    if (score >= 75) {
        return "low";
    }
    if (score >= 55) {
        return "medium";
    }
    return "high";
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const computeStability = (values) => {
    if (values.length <= 1) {
        return 1;
    }
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length;
    return clamp(1 - Math.sqrt(variance) / (average || 1), 0, 1);
};
exports.creditService = {
    generateForFarmer(farmerId) {
        const farms = farm_service_1.farmService.listByFarmerId(farmerId);
        if (farms.length === 0) {
            throw new Error("No farms found for the specified farmer.");
        }
        const farmIds = farms.map((farm) => farm.id);
        const latestProofs = farmIds
            .flatMap((farmId) => store_1.store.proofRecords.get(farmId) ?? [])
            .sort((a, b) => b.proof_object.timestamp.localeCompare(a.proof_object.timestamp))
            .slice(0, 6);
        if (latestProofs.length === 0) {
            throw new Error("At least one proof is required for credit scoring.");
        }
        const healthScores = latestProofs.map((proof) => proof.proof_object.health_score);
        const yieldPredictions = latestProofs.map((proof) => proof.proof_object.yield_prediction);
        const avgHealth = healthScores.reduce((sum, score) => sum + score, 0) / healthScores.length;
        const avgYield = yieldPredictions.reduce((sum, value) => sum + value, 0) / yieldPredictions.length;
        const yieldStability = computeStability(yieldPredictions);
        const trendAdjustment = yieldPredictions.length > 1 &&
            yieldPredictions[0] > yieldPredictions[yieldPredictions.length - 1]
            ? 8
            : 2;
        const triggeredClaims = farmIds
            .flatMap((farmId) => insurance_service_1.insuranceService.listByFarm(farmId))
            .filter((claim) => claim.triggered).length;
        const claimPenalty = Math.min(triggeredClaims * 4, 16);
        const creditScore = Math.round(clamp(35 +
            avgHealth * 0.42 +
            yieldStability * 18 +
            trendAdjustment -
            claimPenalty, 30, 98));
        const recommendedLoan = Math.round(Math.max(30000, avgYield * 18000 * (creditScore / 100)));
        const profile = {
            id: store_1.store.nextId("credit"),
            farmer_id: farmerId,
            credit_score: creditScore,
            recommended_loan: recommendedLoan,
            risk_level: toRiskLevel(creditScore),
            proof_count_used: latestProofs.length,
            generated_at: new Date().toISOString(),
        };
        pushItem(store_1.store.creditProfilesByFarmer, farmerId, profile);
        return profile;
    },
    generateForFarm(farmId) {
        const farm = farm_service_1.farmService.getById(farmId);
        return exports.creditService.generateForFarmer(farm.aadhaar_id);
    },
    latestByFarmer(farmerId) {
        return (0, store_1.getLatest)(store_1.store.creditProfilesByFarmer.get(farmerId));
    },
    latestByFarm(farmId) {
        const farm = farm_service_1.farmService.getById(farmId);
        return exports.creditService.latestByFarmer(farm.aadhaar_id);
    },
};
