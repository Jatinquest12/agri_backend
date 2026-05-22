import { isDatabaseEnabled } from "../../db/connection";
import { proofRepository } from "../../db/repositories/proof.repository";
import { store } from "../../data/store";
import type { ProofDocumentV1, UnifiedProofRecord } from "../../types/domain";
import { sha256 } from "../../utils/crypto";
import { recordBlockchainTx, findProofHashOnChain } from "../../utils/blockchain";
import { farmService } from "../farms/farm.service";

const canonicalBody = (farmId: string): Omit<ProofDocumentV1, "content_hash"> => {
  const farm = farmService.getById(farmId);
  const created_at = new Date().toISOString();
  const assertions: ProofDocumentV1["assertions"] = [
    { key: "crop_type", value: farm.crop_type },
    { key: "land_area_acres", value: farm.land_area_acres },
    { key: "metadata_hash", value: farm.metadata_hash },
    { key: "registry_tx", value: farm.blockchain_tx_id },
  ];
  return {
    schema_version: "1.0",
    farm_id: farmId,
    created_at,
    assertions,
  };
};

const indexRecord = (record: UnifiedProofRecord): void => {
  store.unifiedProofsById.set(record.id, record);
  store.proofDocumentsByHash.set(record.content_hash, record.document);
};

const persistRecord = async (record: UnifiedProofRecord): Promise<void> => {
  if (isDatabaseEnabled()) {
    await proofRepository.insert(record);
  }
};

export const proofService = {
  create(farmId: string): UnifiedProofRecord {
    const body = canonicalBody(farmId);
    const content_hash = sha256(JSON.stringify(body));
    const doc: ProofDocumentV1 = { ...body, content_hash };
    const id = store.nextId("proof");
    const record: UnifiedProofRecord = {
      id,
      farm_id: farmId,
      content_hash,
      document: doc,
      created_at: doc.created_at,
    };
    indexRecord(record);
    void persistRecord(record);
    return record;
  },

  getById(proofId: string): UnifiedProofRecord {
    const rec =
      store.unifiedProofsById.get(proofId) ??
      (() => {
        throw new Error("Proof not found.");
      })();
    return rec;
  },

  async getByIdAsync(proofId: string): Promise<UnifiedProofRecord> {
    const mem = store.unifiedProofsById.get(proofId);
    if (mem) return mem;
    if (isDatabaseEnabled()) {
      const row = await proofRepository.findById(proofId);
      if (row) {
        indexRecord(row);
        return row;
      }
    }
    throw new Error("Proof not found.");
  },

  getByHash(hash: string): ProofDocumentV1 {
    const doc = store.proofDocumentsByHash.get(hash);
    if (!doc) {
      throw new Error("Proof document not found for hash.");
    }
    return doc;
  },

  async anchor(proofIdOrHash: string): Promise<{
    record: UnifiedProofRecord;
    blockchain: import("../../types/domain").BlockchainTransaction;
  }> {
    let record =
      store.unifiedProofsById.get(proofIdOrHash) ??
      [...store.unifiedProofsById.values()].find(
        (r) => r.content_hash === proofIdOrHash,
      );
    if (!record && isDatabaseEnabled()) {
      record =
        (await proofRepository.findById(proofIdOrHash)) ??
        (await proofRepository.findByHash(proofIdOrHash)) ??
        undefined;
      if (record) indexRecord(record);
    }
    if (!record) {
      throw new Error("Proof not found.");
    }
    const blockchain = await recordBlockchainTx("anchorProof", {
      farm_id: record.farm_id,
      proof_hash: record.content_hash,
      schema_version: record.document.schema_version,
    });
    record.blockchain_tx_id = blockchain.tx_id;
    record.anchored_at = blockchain.timestamp;
    indexRecord(record);
    if (isDatabaseEnabled()) {
      await proofRepository.updateAnchor(
        record.id,
        blockchain.tx_id,
        record.anchored_at,
      );
    }
    return { record, blockchain };
  },

  async verify(params: {
    farm_id?: string;
    proof_id?: string;
    hash?: string;
  }): Promise<{
    verified: boolean;
    proof_id?: string;
    chain: import("../../types/domain").BlockchainTransaction | null;
    document: ProofDocumentV1 | null;
    record: UnifiedProofRecord | null;
  }> {
    let record: UnifiedProofRecord | null = null;
    let hash = params.hash;

    if (params.proof_id) {
      try {
        record = await this.getByIdAsync(params.proof_id);
        hash = record.content_hash;
      } catch {
        record = null;
      }
    } else if (hash) {
      const doc = store.proofDocumentsByHash.get(hash) ?? null;
      if (doc) {
        record =
          [...store.unifiedProofsById.values()].find(
            (r) => r.content_hash === hash,
          ) ?? null;
      }
    }

    const farmId = params.farm_id ?? record?.farm_id;
    if (!farmId || !hash) {
      throw new Error("farm_id and hash (or proof_id) required.");
    }

    const document = store.proofDocumentsByHash.get(hash) ?? null;
    const chain = await findProofHashOnChain(farmId, hash);
    const docOk = document !== null && document.farm_id === farmId;
    return {
      verified: Boolean(chain) || docOk,
      proof_id: record?.id,
      chain: chain ?? null,
      document,
      record,
    };
  },
};

/** @deprecated use proofService — kept for existing imports */
export const proofMvpService = {
  createDocument: (farmId: string) => proofService.create(farmId).document,
  getByHash: (hash: string) => proofService.getByHash(hash),
  anchor: async (hash: string) => {
    const r = await proofService.anchor(hash);
    return { document: r.record.document, blockchain: r.blockchain };
  },
  verify: (farmId: string, hash: string) =>
    proofService.verify({ farm_id: farmId, hash }),
};
