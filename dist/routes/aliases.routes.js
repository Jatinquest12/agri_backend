"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aliasesRouter = void 0;
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const farm_service_1 = require("../modules/farms/farm.service");
const monitoring_service_1 = require("../modules/monitoring/monitoring.service");
const ingestion_service_1 = require("../modules/ingestion/ingestion.service");
const proof_service_1 = require("../modules/proof/proof.service");
/**
 * OpenAPI-aligned path aliases (spec paths without /api prefix segment duplication).
 */
exports.aliasesRouter = (0, express_1.Router)();
exports.aliasesRouter.post("/farm/create", async (req, res) => {
    const { farmer_name, aadhaar_id, land_survey_number, crop_type, land_area_acres, gps, } = req.body;
    if (!farmer_name ||
        !aadhaar_id ||
        !land_survey_number ||
        !crop_type ||
        typeof land_area_acres !== "number" ||
        !gps) {
        return res.status(400).json({ message: "Missing required farm fields" });
    }
    try {
        const registration = await farm_service_1.farmService.register({
            farmer_name,
            aadhaar_id,
            land_survey_number,
            crop_type,
            land_area_acres,
            gps,
        });
        return res.status(201).json(registration);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.aliasesRouter.get("/farm/:id", (req, res) => {
    try {
        const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        const farm = farm_service_1.farmService.getById(id);
        return res.json({ farm });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
exports.aliasesRouter.put("/farm/update", auth_middleware_1.requireAuth, async (req, res) => {
    try {
        const farmId = String(req.body?.farm_id ?? req.body?.id ?? "");
        if (!farmId) {
            return res.status(400).json({ message: "farm_id required" });
        }
        const { farm_id: _omit, id: _id2, ...patch } = req.body;
        const farm = await farm_service_1.farmService.updateFarm(farmId, { id: req.user.id, role: req.user.role }, patch);
        return res.json({ farm });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
const resolveFarmId = (req) => {
    const id = req.body?.farm_id ?? req.query?.farm_id;
    if (!id)
        throw new Error("farm_id required in body or query");
    return String(id);
};
exports.aliasesRouter.post("/sensor/data", (req, res) => {
    try {
        const farmId = resolveFarmId(req);
        const { soil_moisture, temperature, timestamp } = req.body;
        if (typeof soil_moisture !== "number" || typeof temperature !== "number") {
            return res.status(400).json({
                message: "Required: farm_id, soil_moisture, temperature",
            });
        }
        const record = monitoring_service_1.monitoringService.ingestSource(farmId, {
            source: "iot",
            timestamp: typeof timestamp === "string" ? timestamp : undefined,
            payload: { soil_moisture, temperature },
        });
        return res.status(201).json({ raw_record: record });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.aliasesRouter.post("/satellite/data", async (req, res) => {
    try {
        const farmId = resolveFarmId(req);
        const body = req.body;
        if (typeof body.ndvi_index === "number") {
            const record = monitoring_service_1.monitoringService.ingestSource(farmId, {
                source: "satellite",
                payload: {
                    ndvi_index: body.ndvi_index,
                    crop_index: typeof body.crop_index === "number" ? body.crop_index : 0,
                },
                timestamp: typeof body.timestamp === "string" ? body.timestamp : undefined,
            });
            return res.status(201).json({ raw_record: record });
        }
        const { job } = await ingestion_service_1.ingestionService.enqueueAndMaybeQueue({
            farm_id: farmId,
            source: "satellite",
            payload: body,
        });
        return res.status(202).json({ job, message: "Satellite ingestion queued" });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.aliasesRouter.post("/weather/data", async (req, res) => {
    try {
        const farmId = resolveFarmId(req);
        const body = req.body;
        if (typeof body.rainfall === "number") {
            const payload = { rainfall: body.rainfall };
            if (typeof body.temperature === "number") {
                payload.temperature = body.temperature;
            }
            const record = monitoring_service_1.monitoringService.ingestSource(farmId, {
                source: "weather",
                payload,
                timestamp: typeof body.timestamp === "string" ? body.timestamp : undefined,
            });
            return res.status(201).json({ raw_record: record });
        }
        const { job } = await ingestion_service_1.ingestionService.enqueueAndMaybeQueue({
            farm_id: farmId,
            source: "weather",
            payload: body,
        });
        return res.status(202).json({ job, message: "Weather ingestion queued" });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.aliasesRouter.post("/proof/create", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const farm_id = String(req.body?.farm_id ?? "");
        if (!farm_id) {
            return res.status(400).json({ message: "farm_id required" });
        }
        const proof = proof_service_1.proofService.create(farm_id);
        return res.status(201).json({ proof });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.aliasesRouter.get("/proof/:id", async (req, res) => {
    try {
        const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        const proof = await proof_service_1.proofService.getByIdAsync(id);
        return res.json({ proof });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
