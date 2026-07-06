"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workflowRouter = void 0;
const express_1 = require("express");
const workflow_service_1 = require("./workflow.service");
exports.workflowRouter = (0, express_1.Router)();
exports.workflowRouter.post("/:farmId/run-cycle", async (req, res) => {
    const { farmId } = req.params;
    const { iot, satellite, weather, product, claim_threshold } = req.body;
    if (!iot ||
        typeof iot.soil_moisture !== "number" ||
        typeof iot.temperature !== "number" ||
        !satellite ||
        typeof satellite.ndvi_index !== "number" ||
        !weather ||
        typeof weather.rainfall !== "number") {
        return res.status(400).json({
            message: "Required body: iot{soil_moisture,temperature}, satellite{ndvi_index}, weather{rainfall}",
        });
    }
    try {
        const result = await workflow_service_1.workflowService.runCycle(farmId, {
            iot,
            satellite,
            weather,
            product,
            claim_threshold,
        });
        return res.status(201).json({
            message: "End-to-end farm cycle completed.",
            result,
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
