"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.insuranceRouter = void 0;
const express_1 = require("express");
const insurance_service_1 = require("./insurance.service");
exports.insuranceRouter = (0, express_1.Router)();
exports.insuranceRouter.post("/:farmId/evaluate", async (req, res) => {
    const threshold = typeof req.body?.health_score_threshold === "number"
        ? req.body.health_score_threshold
        : 45;
    try {
        const claim = await insurance_service_1.insuranceService.evaluate(req.params.farmId, threshold);
        return res.status(201).json({
            message: claim.triggered
                ? "Insurance claim event created and smart contract triggerClaim executed."
                : "Claim validation failed; no smart contract trigger sent.",
            claim,
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.insuranceRouter.get("/:farmId/claims", (req, res) => {
    try {
        const claims = insurance_service_1.insuranceService.listByFarm(req.params.farmId);
        return res.json({ claims });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
exports.insuranceRouter.get("/claims/all", (_req, res) => {
    return res.json({ claims: insurance_service_1.insuranceService.listAll() });
});
