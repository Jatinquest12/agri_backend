"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.poaRouter = void 0;
const express_1 = require("express");
const poa_service_1 = require("./poa.service");
exports.poaRouter = (0, express_1.Router)();
exports.poaRouter.post("/:farmId/generate", async (req, res) => {
    try {
        const proof = await poa_service_1.poaService.generate(req.params.farmId);
        return res.status(201).json({
            message: "Proof object generated, hashed, stored, and anchored on blockchain.",
            proof,
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.poaRouter.get("/:farmId/latest", (req, res) => {
    try {
        const proof = poa_service_1.poaService.getLatest(req.params.farmId);
        if (!proof) {
            return res.status(404).json({ message: "No proof found." });
        }
        return res.json({ proof });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
