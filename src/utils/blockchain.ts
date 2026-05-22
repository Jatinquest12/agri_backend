import { store } from "../data/store";
import type { BlockchainTransaction } from "../types/domain";
import { auditService } from "../modules/audit/audit.service";
import {
  evaluateFabricTransaction,
  fabricGatewayEnabled,
  submitFabricTransaction,
} from "../integrations/fabric-gateway";

const recordLocalBlockchainTx = (
  contractMethod: BlockchainTransaction["contract_method"],
  payload: BlockchainTransaction["payload"],
): BlockchainTransaction => {
  const tx: BlockchainTransaction = {
    tx_id: store.nextId("tx"),
    contract_method: contractMethod,
    payload,
    timestamp: new Date().toISOString(),
  };

  store.blockchainLedger.set(tx.tx_id, tx);
  auditService.append({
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

export const recordBlockchainTx = async (
  contractMethod: BlockchainTransaction["contract_method"],
  payload: BlockchainTransaction["payload"],
): Promise<BlockchainTransaction> => {
  if (!fabricGatewayEnabled()) {
    return recordLocalBlockchainTx(contractMethod, payload);
  }

  if (contractMethod === "anchorAudit" || contractMethod === "triggerClaim") {
    return recordLocalBlockchainTx(contractMethod, payload);
  }

  let fabricTxId = "submitted";
  if (contractMethod === "createFarm") {
    fabricTxId = await submitFabricTransaction(
      "farmRegistry",
      "CreateFarm",
      String(payload.farm_id),
      String(payload.farm_hash),
      String(payload.owner_did_hash ?? ""),
    );
  } else if (contractMethod === "storeProof") {
    fabricTxId = await submitFabricTransaction(
      "proofStore",
      "StoreProof",
      String(payload.proof_id ?? `proof-${Date.now()}`),
      String(payload.proof_hash),
      String(payload.model_version ?? "poa-v1"),
      String(payload.proof_uri ?? payload.storage_reference ?? ""),
    );
  } else if (contractMethod === "anchorProof") {
    const proofRef = String(
      payload.proof_ref ?? payload.proof_hash ?? `doc-${Date.now()}`,
    );
    fabricTxId = await submitFabricTransaction(
      "proofStore",
      "StoreProof",
      proofRef,
      String(payload.proof_hash),
      String(payload.model_version ?? payload.schema_version ?? "proof-doc-v1"),
      String(
        payload.storage_reference ??
          `offchain://proof-docs/${String(payload.proof_hash)}`,
      ),
    );
  } else if (contractMethod === "anchorBatch") {
    fabricTxId = await submitFabricTransaction(
      "dataAnchor",
      "AnchorBatch",
      String(payload.batch_hash),
      String(payload.source_type ?? "unknown"),
    );
  } else {
    return recordLocalBlockchainTx(contractMethod, payload);
  }

  const tx: BlockchainTransaction = {
    tx_id: fabricTxId,
    contract_method: contractMethod,
    payload,
    timestamp: new Date().toISOString(),
  };
  store.blockchainLedger.set(tx.tx_id, tx);
  auditService.append({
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

export const findProofHashOnChain = async (
  farmId: string,
  proofHash: string,
): Promise<BlockchainTransaction | undefined> => {
  if (fabricGatewayEnabled()) {
    const existsRaw = await evaluateFabricTransaction(
      "proofStore",
      "VerifyProof",
      proofHash,
    );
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

  for (const tx of store.blockchainLedger.values()) {
    const matchProof =
      (tx.contract_method === "storeProof" ||
        tx.contract_method === "anchorProof") &&
      String(tx.payload.farm_id) === farmId &&
      String(tx.payload.proof_hash) === proofHash;
    if (matchProof) {
      return tx;
    }
  }
  return undefined;
};
