import { getLatest, store } from "../../data/store";
import type { MarketplaceRecord } from "../../types/domain";
import { findProofHashOnChain } from "../../utils/blockchain";
import { shortToken } from "../../utils/crypto";
import { farmService } from "../farms/farm.service";
import { poaService } from "../poa/poa.service";

const pushItem = <T>(map: Map<string, T[]>, key: string, value: T): void => {
  const list = map.get(key) ?? [];
  list.push(value);
  map.set(key, list);
};

export const traceabilityService = {
  tagProduct(
    farmId: string,
    input: { product_name: string; batch_number: string },
  ): MarketplaceRecord {
    const farm = farmService.getById(farmId);
    const proof = poaService.getLatest(farmId);

    if (!proof) {
      throw new Error("Generate proof before creating marketplace QR token.");
    }

    const record: MarketplaceRecord = {
      id: store.nextId("product"),
      farm_id: farmId,
      product_name: input.product_name,
      batch_number: input.batch_number,
      qr_token: shortToken("qr"),
      proof_hash: proof.proof_hash,
      crop_origin: `${farm.land_survey_number} (${farm.farmer_name})`,
      quality_score: proof.proof_object.health_score,
      created_at: new Date().toISOString(),
    };

    pushItem(store.marketplaceByFarm, farmId, record);
    store.marketplaceByToken.set(record.qr_token, record);
    return record;
  },

  latestByFarm(farmId: string): MarketplaceRecord | undefined {
    farmService.getById(farmId);
    return getLatest(store.marketplaceByFarm.get(farmId));
  },

  async verifyByToken(token: string) {
    const record = store.marketplaceByToken.get(token);
    if (!record) {
      return undefined;
    }

    const chainTx = await findProofHashOnChain(record.farm_id, record.proof_hash);
    return {
      valid: Boolean(chainTx),
      qr_token: token,
      crop_origin: record.crop_origin,
      quality_score: record.quality_score,
      proof_hash: record.proof_hash,
      blockchain_tx_id: chainTx?.tx_id,
      record,
    };
  },
};
