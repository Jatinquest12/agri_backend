import { getLatest, store } from "../../data/store";
import type { InsuranceClaimEvent } from "../../types/domain";
import {
  recordBlockchainTx,
  getInsuranceClaimOnChain,
} from "../../utils/blockchain";
import { farmService } from "../farms/farm.service";
import { monitoringService } from "../monitoring/monitoring.service";
import { poaService } from "../poa/poa.service";

const pushItem = <T>(map: Map<string, T[]>, key: string, value: T): void => {
  const list = map.get(key) ?? [];
  list.push(value);
  map.set(key, list);
};

export const insuranceService = {
  async evaluate(farmId: string, threshold = 45): Promise<InsuranceClaimEvent> {
    const farm = farmService.getById(farmId);
    const aiOutput = monitoringService.getLatestAiOutput(farmId);
    const satellite = monitoringService.getLatestSourceData(farmId, "satellite");
    const weather = monitoringService.getLatestSourceData(farmId, "weather");

    if (!aiOutput) {
      throw new Error("AI insight required before insurance evaluation.");
    }

    const satelliteNdvi =
      typeof satellite?.payload.ndvi_index === "number"
        ? satellite.payload.ndvi_index
        : undefined;
    const rainfall =
      typeof weather?.payload.rainfall === "number" ? weather.payload.rainfall : undefined;
    const satelliteCrossCheck =
      typeof satelliteNdvi === "number" && satelliteNdvi < 0.35;
    const weatherCrossCheck =
      typeof rainfall === "number" && (rainfall < 8 || rainfall > 120);

    const triggered =
      (aiOutput.health_score < threshold || aiOutput.anomaly_flag) &&
      satelliteCrossCheck &&
      weatherCrossCheck;

    const baselineYield = farm.land_area_acres * 4;
    const yieldLossRatio = clamp(
      (baselineYield - aiOutput.predicted_yield) / (baselineYield || 1),
      0,
      1,
    );
    const payoutAmount = triggered
      ? Math.round(yieldLossRatio * farm.land_area_acres * 28000)
      : 0;

    const latestProof = poaService.getLatest(farmId) ?? (await poaService.generate(farmId));
    const blockchainTx = triggered
      ? await recordBlockchainTx("triggerClaim", {
          claim_id: `claim-${farmId}-${Date.now()}`,
          farm_id: farmId,
          proof_hash: latestProof.proof_hash,
          triggered_by: "ai-engine",
          payout_amount: String(payoutAmount),
        })
      : undefined;

    const claim: InsuranceClaimEvent = {
      id: store.nextId("claim"),
      farm_id: farmId,
      proof_hash: latestProof.proof_hash,
      triggered,
      reason: triggered
        ? `Anomaly confirmed by satellite and weather cross-checks. Health score ${aiOutput.health_score}.`
        : "Claim not triggered because cross-validation conditions were not met.",
      payout_amount: payoutAmount,
      payment_mode: "direct_bank_transfer",
      validation: {
        satellite_cross_check: satelliteCrossCheck,
        weather_cross_check: weatherCrossCheck,
      },
      blockchain_tx_id: blockchainTx?.tx_id,
      created_at: new Date().toISOString(),
    };

    pushItem(store.claims, farmId, claim);
    return claim;
  },

  listByFarm(farmId: string): InsuranceClaimEvent[] {
    farmService.getById(farmId);
    return store.claims.get(farmId) ?? [];
  },

  listAll(): InsuranceClaimEvent[] {
    return Array.from(store.claims.values()).flat();
  },

  latestByFarm(farmId: string): InsuranceClaimEvent | undefined {
    farmService.getById(farmId);
    return getLatest(store.claims.get(farmId));
  },

  /**
   * Record an oracle validation for an on-chain claim.
   * oracleId must be "oracle_1" or "oracle_2".
   */
  async validateClaim(
    claimId: string,
    oracleId: "oracle_1" | "oracle_2",
  ): Promise<{ tx_id: string }> {
    const tx = await recordBlockchainTx("validateClaim", {
      claim_id: claimId,
      oracle_id: oracleId,
    });
    return { tx_id: tx.tx_id };
  },

  /** Release payout for a VALIDATED on-chain claim. */
  async releasePayout(claimId: string): Promise<{ tx_id: string }> {
    const tx = await recordBlockchainTx("releasePayout", {
      claim_id: claimId,
    });
    return { tx_id: tx.tx_id };
  },

  /** Dispute a PENDING or VALIDATED on-chain claim with a reason. */
  async disputeClaim(
    claimId: string,
    disputeReason: string,
  ): Promise<{ tx_id: string }> {
    const tx = await recordBlockchainTx("disputeClaim", {
      claim_id: claimId,
      dispute_reason: disputeReason,
    });
    return { tx_id: tx.tx_id };
  },

  /** Read the on-chain claim record (Fabric evaluate, no new tx). */
  async getClaimOnChain(
    claimId: string,
  ): Promise<Record<string, unknown> | undefined> {
    return getInsuranceClaimOnChain(claimId);
  },
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));
