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
