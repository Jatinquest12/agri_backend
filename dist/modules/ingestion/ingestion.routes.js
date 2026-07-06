"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestionRouter = void 0;
const express_1 = require("express");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const ingestion_service_1 = require("./ingestion.service");
exports.ingestionRouter = (0, express_1.Router)();
const paramAsString = (v) => Array.isArray(v) ? v[0] : v;
exports.ingestionRouter.post("/jobs", auth_middleware_1.requireAuth, async (req, res) => {
    try {
        const farm_id = String(req.body?.farm_id ?? "");
        const source = String(req.body?.source ?? "");
        const payload = req.body?.payload ?? {};
        if (!farm_id || !["satellite", "weather", "manual_image"].includes(source)) {
            return res.status(400).json({
                message: "farm_id and source (satellite|weather|manual_image) required",
            });
        }
        const sync = Boolean(req.body?.process_immediately ?? true);
        if (sync) {
            const { job } = await ingestion_service_1.ingestionService.enqueueAndProcess({
                farm_id,
                source,
                payload,
            });
            return res.status(201).json({ job });
        }
        const job = ingestion_service_1.ingestionService.enqueue({ farm_id, source, payload });
        return res.status(202).json({ job });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.ingestionRouter.get("/jobs/:jobId", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const job = ingestion_service_1.ingestionService.getJob(paramAsString(req.params.jobId));
        return res.json({ job });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
exports.ingestionRouter.post("/jobs/:jobId/process", auth_middleware_1.requireAuth, async (req, res) => {
    try {
        const job = await ingestion_service_1.ingestionService.processJob(paramAsString(req.params.jobId));
        return res.json({ job });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
