"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.traceabilityRouter = void 0;
const express_1 = require("express");
const traceability_service_1 = require("./traceability.service");
exports.traceabilityRouter = (0, express_1.Router)();
exports.traceabilityRouter.post("/:farmId/products/tag", (req, res) => {
    const { product_name, batch_number } = req.body;
    if (!product_name || !batch_number) {
        return res
            .status(400)
            .json({ message: "Required fields: product_name, batch_number" });
    }
    try {
        const traceability = traceability_service_1.traceabilityService.tagProduct(req.params.farmId, {
            product_name,
            batch_number,
        });
        return res.status(201).json({
            message: "Marketplace QR token generated and linked to proof hash.",
            traceability,
            verification_url: `/api/traceability/scan/${traceability.qr_token}`,
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.traceabilityRouter.get("/:farmId/latest", (req, res) => {
    try {
        const traceability = traceability_service_1.traceabilityService.latestByFarm(req.params.farmId);
        if (!traceability) {
            return res.status(404).json({ message: "No traceability record issued." });
        }
        return res.json({ traceability });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
exports.traceabilityRouter.get("/scan/:token", async (req, res) => {
    const verification = await traceability_service_1.traceabilityService.verifyByToken(req.params.token);
    if (!verification) {
        return res.status(404).json({ message: "Invalid or unknown traceability token." });
    }
    return res.json(verification);
});
