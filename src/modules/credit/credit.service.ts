import { getLatest, store } from "../../data/store";
import type { CreditProfile, RiskLevel } from "../../types/domain";
import { recordBlockchainTx } from "../../utils/blockchain";
import { fabricGatewayEnabled } from "../../integrations/fabric-gateway";
import { farmService } from "../farms/farm.service";
import { insuranceService } from "../insurance/insurance.service";

const pushItem = <T>(map: Map<string, T[]>, key: string, value: T): void => {
  const list = map.get(key) ?? [];
  list.push(value);
  map.set(key, list);
};

const toRiskLevel = (score: number): RiskLevel => {
  if (score >= 75) {
    return "low";
  }
  if (score >= 55) {
    return "medium";
  }
  return "high";
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const computeStability = (values: number[]): number => {
  if (values.length <= 1) {
    return 1;
  }
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length;
  return clamp(1 - Math.sqrt(variance) / (average || 1), 0, 1);
};

export const creditService = {
  async generateForFarmer(farmerId: string): Promise<CreditProfile> {
    const farms = farmService.listByFarmerId(farmerId);
    if (farms.length === 0) {
      throw new Error("No farms found for the specified farmer.");
    }

    const farmIds = farms.map((farm) => farm.id);
    const latestProofs = farmIds
      .flatMap((farmId) => store.proofRecords.get(farmId) ?? [])
      .sort((a, b) => b.proof_object.timestamp.localeCompare(a.proof_object.timestamp))
      .slice(0, 6);

    if (latestProofs.length === 0) {
      throw new Error("At least one proof is required for credit scoring.");
    }

    const healthScores = latestProofs.map((proof) => proof.proof_object.health_score);
    const yieldPredictions = latestProofs.map(
      (proof) => proof.proof_object.yield_prediction,
    );
    const avgHealth =
      healthScores.reduce((sum, score) => sum + score, 0) / healthScores.length;
    const avgYield =
      yieldPredictions.reduce((sum, value) => sum + value, 0) / yieldPredictions.length;
    const yieldStability = computeStability(yieldPredictions);
    const trendAdjustment =
      yieldPredictions.length > 1 &&
      yieldPredictions[0] > yieldPredictions[yieldPredictions.length - 1]
        ? 8
        : 2;
    const triggeredClaims = farmIds
      .flatMap((farmId) => insuranceService.listByFarm(farmId))
      .filter((claim) => claim.triggered).length;
    const claimPenalty = Math.min(triggeredClaims * 4, 16);

    const creditScore = Math.round(
      clamp(
        35 +
          avgHealth * 0.42 +
          yieldStability * 18 +
          trendAdjustment -
          claimPenalty,
        30,
        98,
      ),
    );
    const recommendedLoan = Math.round(
      Math.max(30000, avgYield * 18000 * (creditScore / 100)),
    );

    const profile: CreditProfile = {
      id: store.nextId("credit"),
      farmer_id: farmerId,
      credit_score: creditScore,
      recommended_loan: recommendedLoan,
      risk_level: toRiskLevel(creditScore),
      proof_count_used: latestProofs.length,
      generated_at: new Date().toISOString(),
    };

    // Anchor the credit score on-chain when Fabric is enabled.
    if (fabricGatewayEnabled()) {
      const snapshotId = `snapshot-${farmerId}-${Date.now()}`;
      const proofRefs = latestProofs.map((p) => p.proof_hash);
      try {
        await recordBlockchainTx("computeScore", {
          snapshot_id: snapshotId,
          farm_id: farmIds[0],
          credit_score: String(creditScore),
          model_version: "credit-v1",
          proof_refs: JSON.stringify(proofRefs),
        });
        profile.blockchain_snapshot_id = snapshotId;
      } catch (err) {
        // Non-fatal: log and continue so local profile is still returned.
        console.warn("[credit] Failed to anchor score on-chain:", (err as Error).message);
      }
    }

    pushItem(store.creditProfilesByFarmer, farmerId, profile);
    return profile;
  },

  async generateForFarm(farmId: string): Promise<CreditProfile> {
    const farm = farmService.getById(farmId);
    return creditService.generateForFarmer(farm.aadhaar_id);
  },

  latestByFarmer(farmerId: string): CreditProfile | undefined {
    return getLatest(store.creditProfilesByFarmer.get(farmerId));
  },

  latestByFarm(farmId: string): CreditProfile | undefined {
    const farm = farmService.getById(farmId);
    return creditService.latestByFarmer(farm.aadhaar_id);
  },
};