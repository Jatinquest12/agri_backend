"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workflowService = void 0;
const credit_service_1 = require("../credit/credit.service");
const farm_service_1 = require("../farms/farm.service");
const insurance_service_1 = require("../insurance/insurance.service");
const monitoring_service_1 = require("../monitoring/monitoring.service");
const poa_service_1 = require("../poa/poa.service");
const traceability_service_1 = require("../traceability/traceability.service");
exports.workflowService = {
    async runCycle(farmId, input) {
        const farm = farm_service_1.farmService.getById(farmId);
        const iot = monitoring_service_1.monitoringService.ingestSource(farmId, {
            source: "iot",
            payload: input.iot,
        });
        const satellite = monitoring_service_1.monitoringService.ingestSource(farmId, {
            source: "satellite",
            payload: input.satellite,
        });
        const weather = monitoring_service_1.monitoringService.ingestSource(farmId, {
            source: "weather",
            payload: input.weather,
        });
        const normalized_batch = monitoring_service_1.monitoringService.normalizeLatestBatch(farmId);
        const ai_output = monitoring_service_1.monitoringService.runAiInference(farmId);
        const proof = await poa_service_1.poaService.generate(farmId);
        const claim = await insurance_service_1.insuranceService.evaluate(farmId, input.claim_threshold ?? 45);
        const credit_profile = credit_service_1.creditService.generateForFarmer(farm.aadhaar_id);
        const traceability = traceability_service_1.traceabilityService.tagProduct(farmId, {
            product_name: input.product?.product_name ?? "Produce Batch",
            batch_number: input.product?.batch_number ?? `BATCH-${Date.now()}`,
        });
        return {
            farm,
            ingestion: { iot, satellite, weather },
            normalized_batch,
            ai_output,
            proof,
            claim,
            credit_profile,
            traceability,
        };
    },
};
