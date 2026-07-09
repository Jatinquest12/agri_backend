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

  if (contractMethod === "anchorAudit") {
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
  // ── Credit ──────────────────────────────────────────────────────────────
  } else if (contractMethod === "computeScore") {
    fabricTxId = await submitFabricTransaction(
      "credit",
      "ComputeScore",
      String(payload.snapshot_id),
      String(payload.farm_id),
      String(payload.credit_score),
      String(payload.model_version ?? "credit-v1"),
      String(payload.proof_refs ?? "[]"),
    );
  } else if (contractMethod === "recordLoanEvent") {
    fabricTxId = await submitFabricTransaction(
      "credit",
      "RecordLoanEvent",
      String(payload.loan_id),
      String(payload.farm_id),
      String(payload.event_type),
      String(payload.amount),
      String(payload.snapshot_id),
    );
  // ── Insurance ────────────────────────────────────────────────────────────
  } else if (contractMethod === "triggerClaim") {
    fabricTxId = await submitFabricTransaction(
      "insurance",
      "TriggerClaim",
      String(payload.claim_id),
      String(payload.farm_id),
      String(payload.anomaly_event_ref ?? payload.proof_hash ?? ""),
      String(payload.payout_amount),
    );
  } else if (contractMethod === "validateClaim") {
    fabricTxId = await submitFabricTransaction(
      "insurance",
      "ValidateClaim",
      String(payload.claim_id),
      String(payload.oracle_id),
    );
  } else if (contractMethod === "releasePayout") {
    fabricTxId = await submitFabricTransaction(
      "insurance",
      "ReleasePayout",
      String(payload.claim_id),
    );
  } else if (contractMethod === "disputeClaim") {
    fabricTxId = await submitFabricTransaction(
      "insurance",
      "DisputeClaim",
      String(payload.claim_id),
      String(payload.dispute_reason),
    );
  // ── Marketplace ──────────────────────────────────────────────────────────
  } else if (contractMethod === "mintToken") {
    fabricTxId = await submitFabricTransaction(
      "marketplace",
      "MintToken",
      String(payload.token_id),
      String(payload.farm_id),
      String(payload.harvest_ref),
      String(payload.batch_hash),
      String(payload.owner_did_hash),
      String(payload.qr_code_ref ?? ""),
    );
  } else if (contractMethod === "transferToken") {
    fabricTxId = await submitFabricTransaction(
      "marketplace",
      "TransferToken",
      String(payload.token_id),
      String(payload.to_owner_did_hash),
      String(payload.htlc_hash_lock),
    );
  } else if (contractMethod === "claimTransfer") {
    fabricTxId = await submitFabricTransaction(
      "marketplace",
      "ClaimTransfer",
      String(payload.token_id),
      String(payload.htlc_secret),
    );
  } else if (contractMethod === "recallToken") {
    fabricTxId = await submitFabricTransaction(
      "marketplace",
      "RecallToken",
      String(payload.token_id),
      String(payload.recall_reason),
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

/** Fetch a credit snapshot record from the ledger by snapshotId. */
export const getCreditSnapshotOnChain = async (
  snapshotId: string,
): Promise<Record<string, unknown> | undefined> => {
  if (!fabricGatewayEnabled()) return undefined;
  try {
    const raw = await evaluateFabricTransaction(
      "credit",
      "GetCreditSnapshot",
      snapshotId,
    );
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return undefined;
  }
};

/** Fetch an insurance claim record from the ledger by claimId. */
export const getInsuranceClaimOnChain = async (
  claimId: string,
): Promise<Record<string, unknown> | undefined> => {
  if (!fabricGatewayEnabled()) return undefined;
  try {
    const raw = await evaluateFabricTransaction(
      "insurance",
      "GetClaim",
      claimId,
    );
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return undefined;
  }
};

/** Fetch a commodity token record from the ledger by tokenId. */
export const getTokenOnChain = async (
  tokenId: string,
): Promise<Record<string, unknown> | undefined> => {
  if (!fabricGatewayEnabled()) return undefined;
  try {
    const raw = await evaluateFabricTransaction(
      "marketplace",
      "GetTokenProof",
      tokenId,
    );
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return undefined;
  }
};
