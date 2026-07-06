"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.blockchainRouter = void 0;
const express_1 = require("express");
const blockchain_service_1 = require("./blockchain.service");
exports.blockchainRouter = (0, express_1.Router)();
/**
 * Public (no auth) — useful for admin UI + ops to confirm Fabric gateway + chaincode.
 */
exports.blockchainRouter.get("/status", async (_req, res) => {
    try {
        const status = await (0, blockchain_service_1.getBlockchainStatus)();
        return res.json(status);
    }
    catch (error) {
        return res.status(500).json({
            message: error.message,
        });
    }
});
