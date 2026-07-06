"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recommendationFromScore = exports.computeExpectedYield = exports.computeAnomalyScore = void 0;
const baseYieldByCrop = {
    wheat: 3.8,
    rice: 4.2,
    cotton: 2.1,
    maize: 4.8,
    sugarcane: 28,
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const computeAnomalyScore = (snapshot) => {
    const moistureRisk = clamp((35 - snapshot.soil_moisture) / 35, 0, 1);
    const ndviRisk = clamp((0.5 - snapshot.ndvi_index) / 0.5, 0, 1);
    const rainfallRisk = clamp(Math.abs(snapshot.rainfall - 18) / 30, 0, 1);
    const temperatureRisk = clamp(Math.abs(snapshot.temperature - 28) / 24, 0, 1);
    const weighted = moistureRisk * 0.25 +
        ndviRisk * 0.3 +
        rainfallRisk * 0.15 +
        temperatureRisk * 0.3;
    return Number(clamp(weighted, 0, 1).toFixed(2));
};
exports.computeAnomalyScore = computeAnomalyScore;
const computeExpectedYield = (cropType, landAreaAcres, snapshot) => {
    const baseYield = baseYieldByCrop[cropType];
    const qualityFactor = snapshot.ndvi_index * 0.45 +
        clamp(snapshot.soil_moisture / 100, 0.1, 1) * 0.25 +
        (1 - clamp(Math.abs(snapshot.temperature - 28) / 30, 0, 1)) * 0.15 +
        (1 - clamp(Math.abs(snapshot.rainfall - 18) / 50, 0, 1)) * 0.15;
    const totalYield = baseYield * landAreaAcres * clamp(qualityFactor, 0.25, 1.1);
    return Number(totalYield.toFixed(2));
};
exports.computeExpectedYield = computeExpectedYield;
const recommendationFromScore = (anomalyScore) => {
    if (anomalyScore >= 0.75) {
        return "High risk detected. Prioritize field inspection and insurer alert.";
    }
    if (anomalyScore >= 0.5) {
        return "Moderate anomaly. Increase monitoring frequency and pest control.";
    }
    return "Low risk. Continue regular monitoring cycle.";
};
exports.recommendationFromScore = recommendationFromScore;
