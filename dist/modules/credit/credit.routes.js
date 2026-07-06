"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.creditRouter = void 0;
const express_1 = require("express");
const credit_service_1 = require("./credit.service");
exports.creditRouter = (0, express_1.Router)();
exports.creditRouter.post("/:farmId/generate", (req, res) => {
    try {
        const creditProfile = credit_service_1.creditService.generateForFarm(req.params.farmId);
        return res.status(201).json({
            message: "Credit score generated for financial institutions.",
            creditProfile,
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.creditRouter.get("/:farmId/latest", (req, res) => {
    try {
        const creditProfile = credit_service_1.creditService.latestByFarm(req.params.farmId);
        if (!creditProfile) {
            return res.status(404).json({ message: "No credit score generated yet." });
        }
        return res.json({ creditProfile });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
