"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findProofHashOnChain = exports.recordBlockchainTx = void 0;
const store_1 = require("../data/store");
const audit_service_1 = require("../modules/audit/audit.service");
const fabric_gateway_1 = require("../integrations/fabric-gateway");
const recordLocalBlockchainTx = (contractMethod, payload) => {
    const tx = {
        tx_id: store_1.store.nextId("tx"),
        contract_method: contractMethod,
        payload,
        timestamp: new Date().toISOString(),
    };
    store_1.store.blockchainLedger.set(tx.tx_id, tx);
    audit_service_1.auditService.append({
        type: "blockchain",
        action: contractMethod,
        resource: tx.tx_id,
        metadata: {
            tx_id: tx.tx_id,
            mode: "local_ledger",
        },
    });
    return tx;
};
const recordBlockchainTx = async (contractMethod, payload) => {
    if (!(0, fabric_gateway_1.fabricGatewayEnabled)()) {
        return recordLocalBlockchainTx(contractMethod, payload);
    }
    if (contractMethod === "anchorAudit" || contractMethod === "triggerClaim") {
        return recordLocalBlockchainTx(contractMethod, payload);
    }
    let fabricTxId = "submitted";
    if (contractMethod === "createFarm") {
        fabricTxId = await (0, fabric_gateway_1.submitFabricTransaction)("farmRegistry", "CreateFarm", String(payload.farm_id), String(payload.farm_hash), String(payload.owner_did_hash ?? ""));
    }
    else if (contractMethod === "storeProof") {
        fabricTxId = await (0, fabric_gateway_1.submitFabricTransaction)("proofStore", "StoreProof", String(payload.proof_id ?? `proof-${Date.now()}`), String(payload.proof_hash), String(payload.model_version ?? "poa-v1"), String(payload.proof_uri ?? payload.storage_reference ?? ""));
    }
    else if (contractMethod === "anchorProof") {
        const proofRef = String(payload.proof_ref ?? payload.proof_hash ?? `doc-${Date.now()}`);
        fabricTxId = await (0, fabric_gateway_1.submitFabricTransaction)("proofStore", "StoreProof", proofRef, String(payload.proof_hash), String(payload.model_version ?? payload.schema_version ?? "proof-doc-v1"), String(payload.storage_reference ??
            `offchain://proof-docs/${String(payload.proof_hash)}`));
    }
    else if (contractMethod === "anchorBatch") {
        fabricTxId = await (0, fabric_gateway_1.submitFabricTransaction)("dataAnchor", "AnchorBatch", String(payload.batch_hash), String(payload.source_type ?? "unknown"));
    }
    else {
        return recordLocalBlockchainTx(contractMethod, payload);
    }
    const tx = {
        tx_id: fabricTxId,
        contract_method: contractMethod,
        payload,
        timestamp: new Date().toISOString(),
    };
    store_1.store.blockchainLedger.set(tx.tx_id, tx);
    audit_service_1.auditService.append({
        type: "blockchain",
        action: contractMethod,
        resource: tx.tx_id,
        metadata: {
            tx_id: tx.tx_id,
            mode: "fabric",
        },
    });
    return tx;
};
exports.recordBlockchainTx = recordBlockchainTx;
const findProofHashOnChain = async (farmId, proofHash) => {
    if ((0, fabric_gateway_1.fabricGatewayEnabled)()) {
        const existsRaw = await (0, fabric_gateway_1.evaluateFabricTransaction)("proofStore", "VerifyProof", proofHash);
        const exists = existsRaw.trim().toLowerCase() === "true";
        if (exists) {
            return {
                tx_id: "fabric-ledger-verification",
                contract_method: "storeProof",
                payload: { farm_id: farmId, proof_hash: proofHash },
                timestamp: new Date().toISOString(),
            };
        }
        return undefined;
    }
    for (const tx of store_1.store.blockchainLedger.values()) {
        const matchProof = (tx.contract_method === "storeProof" ||
            tx.contract_method === "anchorProof") &&
            String(tx.payload.farm_id) === farmId &&
            String(tx.payload.proof_hash) === proofHash;
        if (matchProof) {
            return tx;
        }
    }
    return undefined;
};
exports.findProofHashOnChain = findProofHashOnChain;
