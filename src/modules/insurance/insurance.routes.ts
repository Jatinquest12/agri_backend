import { Router } from "express";
import { insuranceService } from "./insurance.service";

export const insuranceRouter = Router();

insuranceRouter.post("/:farmId/evaluate", async (req, res) => {
  const threshold =
    typeof req.body?.health_score_threshold === "number"
      ? req.body.health_score_threshold
      : 45;

  try {
    const claim = await insuranceService.evaluate(req.params.farmId, threshold);
    return res.status(201).json({
      message:
        claim.triggered
          ? "Insurance claim event created and smart contract triggerClaim executed."
          : "Claim validation failed; no smart contract trigger sent.",
      claim,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

insuranceRouter.get("/:farmId/claims", (req, res) => {
  try {
    const claims = insuranceService.listByFarm(req.params.farmId);
    return res.json({ claims });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

insuranceRouter.get("/claims/all", (_req, res) => {
  return res.json({ claims: insuranceService.listAll() });
});

/**
 * POST /insurance/claims/:claimId/validate
 * Body: { oracle_id: "oracle_1" | "oracle_2" }
 * Routes to InsuranceContract.ValidateClaim on Fabric.
 */
insuranceRouter.post("/claims/:claimId/validate", async (req, res) => {
  const { oracle_id } = req.body as { oracle_id?: string };
  if (oracle_id !== "oracle_1" && oracle_id !== "oracle_2") {
    return res.status(400).json({ message: "oracle_id must be 'oracle_1' or 'oracle_2'" });
  }
  try {
    const result = await insuranceService.validateClaim(req.params.claimId, oracle_id);
    return res.json({ message: "Oracle validation recorded.", ...result });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * POST /insurance/claims/:claimId/release
 * Routes to InsuranceContract.ReleasePayout on Fabric.
 */
insuranceRouter.post("/claims/:claimId/release", async (req, res) => {
  try {
    const result = await insuranceService.releasePayout(req.params.claimId);
    return res.json({ message: "Payout released on-chain.", ...result });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * POST /insurance/claims/:claimId/dispute
 * Body: { dispute_reason: string }
 * Routes to InsuranceContract.DisputeClaim on Fabric.
 */
insuranceRouter.post("/claims/:claimId/dispute", async (req, res) => {
  const { dispute_reason } = req.body as { dispute_reason?: string };
  if (!dispute_reason) {
    return res.status(400).json({ message: "dispute_reason is required." });
  }
  try {
    const result = await insuranceService.disputeClaim(req.params.claimId, dispute_reason);
    return res.json({ message: "Claim disputed on-chain.", ...result });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * GET /insurance/claims/:claimId/chain
 * Returns the on-chain InsuranceClaim record (evaluate, no tx).
 */
insuranceRouter.get("/claims/:claimId/chain", async (req, res) => {
  try {
    const record = await insuranceService.getClaimOnChain(req.params.claimId);
    if (!record) {
      return res.status(404).json({ message: "Claim not found on chain or Fabric not enabled." });
    }
    return res.json({ claim: record });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});
