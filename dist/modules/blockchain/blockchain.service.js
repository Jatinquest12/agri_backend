"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBlockchainStatus = getBlockchainStatus;
const fabric_gateway_1 = require("../../integrations/fabric-gateway");
async function getBlockchainStatus() {
    if (!(0, fabric_gateway_1.fabricGatewayEnabled)()) {
        return {
            fabricEnabled: false,
            channel: process.env.FABRIC_CHANNEL,
            chaincode: process.env.FABRIC_CHAINCODE,
            aggregated: String(process.env.FABRIC_AGGREGATED).toLowerCase() === "true",
        };
    }
    const base = {
        fabricEnabled: true,
        channel: process.env.FABRIC_CHANNEL ?? "mychannel",
        chaincode: process.env.FABRIC_CHAINCODE ?? "agrimvp",
        aggregated: String(process.env.FABRIC_AGGREGATED).toLowerCase() === "true",
    };
    const health = async (kind) => {
        try {
            const message = await (0, fabric_gateway_1.evaluateFabricTransaction)(kind, "Health");
            return { ok: true, message: message.trim() };
        }
        catch (e) {
            return { ok: false, error: e.message };
        }
    };
    try {
        const [farmRegistry, dataAnchor, proofStore] = await Promise.all([
            health("farmRegistry"),
            health("dataAnchor"),
            health("proofStore"),
        ]);
        return {
            ...base,
            contracts: { farmRegistry, dataAnchor, proofStore },
        };
    }
    catch (e) {
        return {
            ...base,
            gatewayError: e.message,
        };
    }
}
