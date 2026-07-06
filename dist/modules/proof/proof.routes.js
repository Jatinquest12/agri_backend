"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.proofRouter = void 0;
const express_1 = require("express");
const store_1 = require("../../data/store");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const proof_service_1 = require("./proof.service");
exports.proofRouter = (0, express_1.Router)();
const paramAsString = (v) => Array.isArray(v) ? v[0] : v;
exports.proofRouter.post("/create", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const farm_id = String(req.body?.farm_id ?? "");
        if (!farm_id) {
            return res.status(400).json({ message: "farm_id required" });
        }
        const record = proof_service_1.proofService.create(farm_id);
        return res.status(201).json({ proof: record });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.proofRouter.post("/verify", async (req, res) => {
    try {
        const result = await proof_service_1.proofService.verify({
            farm_id: req.body?.farm_id ? String(req.body.farm_id) : undefined,
            proof_id: req.body?.proof_id ? String(req.body.proof_id) : undefined,
            hash: req.body?.hash ? String(req.body.hash) : undefined,
        });
        return res.json(result);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.proofRouter.get("/verify", async (req, res) => {
    try {
        const result = await proof_service_1.proofService.verify({
            farm_id: req.query.farm_id ? String(req.query.farm_id) : undefined,
            proof_id: req.query.proof_id ? String(req.query.proof_id) : undefined,
            hash: req.query.hash ? String(req.query.hash) : undefined,
        });
        return res.json(result);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.proofRouter.post("/documents", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const farm_id = String(req.body?.farm_id ?? "");
        if (!farm_id) {
            return res.status(400).json({ message: "farm_id required" });
        }
        const record = proof_service_1.proofService.create(farm_id);
        return res.status(201).json({ document: record.document, proof: record });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.proofRouter.post("/documents/:hash/anchor", auth_middleware_1.requireAuth, async (req, res) => {
    try {
        const result = await proof_service_1.proofService.anchor(paramAsString(req.params.hash));
        return res.json({
            document: result.record.document,
            proof: result.record,
            blockchain: result.blockchain,
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.proofRouter.get("/documents/:hash", (req, res) => {
    try {
        const hash = paramAsString(req.params.hash);
        const document = proof_service_1.proofService.getByHash(hash);
        const proof = [...store_1.store.unifiedProofsById.values()].find((r) => r.content_hash === hash);
        return res.json({ document, proof });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
exports.proofRouter.get("/:id", async (req, res) => {
    try {
        const record = await proof_service_1.proofService.getByIdAsync(paramAsString(req.params.id));
        return res.json({ proof: record });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
