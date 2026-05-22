import { getLatest, store } from "../../data/store";
import type { ProofObject, ProofRecord } from "../../types/domain";
import { recordBlockchainTx } from "../../utils/blockchain";
import { sha256, shortToken } from "../../utils/crypto";
import { farmService } from "../farms/farm.service";
import { monitoringService } from "../monitoring/monitoring.service";

const pushItem = <T>(map: Map<string, T[]>, key: string, value: T): void => {
  const list = map.get(key) ?? [];
  list.push(value);
  map.set(key, list);
};

export const poaService = {
  async generate(farmId: string): Promise<ProofRecord> {
    farmService.getById(farmId);
    const aiOutput = monitoringService.getLatestAiOutput(farmId);

    if (!aiOutput) {
      throw new Error(
        "AI output required before generating proof object.",
      );
    }

    const proofObject: ProofObject = {
      farm_id: farmId,
      crop_type: aiOutput.crop_type,
      health_score: aiOutput.health_score,
      yield_prediction: aiOutput.predicted_yield,
      timestamp: new Date().toISOString(),
      ai_confidence: aiOutput.confidence_score,
      data_sources_hash: aiOutput.data_sources_hash,
    };

    const proofHash = sha256(JSON.stringify(proofObject));
    const proofId = recordId(farmId);
    const ipfsCid = shortToken("ipfs");
    const blockchainTx = await recordBlockchainTx("storeProof", {
      proof_id: proofId,
      farm_id: farmId,
      proof_hash: proofHash,
      model_version: `poa-ai-${proofObject.health_score}-${proofObject.crop_type}`,
      ai_confidence: proofObject.ai_confidence,
      data_sources_hash: proofObject.data_sources_hash,
      proof_uri: `ipfs://${ipfsCid}`,
    });

    const record: ProofRecord = {
      id: store.nextId("proof"),
      farm_id: farmId,
      proof_hash: proofHash,
      proof_object: proofObject,
      db_ref: `postgres://proof_records/${farmId}/${shortToken("proof")}`,
      ipfs_cid: ipfsCid,
      blockchain_tx_id: blockchainTx.tx_id,
      created_at: new Date().toISOString(),
    };

    pushItem(store.proofRecords, farmId, record);
    return record;
  },

  getLatest(farmId: string): ProofRecord | undefined {
    farmService.getById(farmId);
    return getLatest(store.proofRecords.get(farmId));
  },
};

const recordId = (farmId: string): string => `proof-${farmId}-${Date.now()}`;
