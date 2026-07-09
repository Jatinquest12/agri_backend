import { Router } from "express";
import { creditService } from "./credit.service";

export const creditRouter = Router();

creditRouter.post("/:farmId/generate", async (req, res) => {
  try {
    const creditProfile = await creditService.generateForFarm(req.params.farmId);
    return res.status(201).json({
      message: "Credit score generated for financial institutions.",
      creditProfile,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

creditRouter.get("/:farmId/latest", (req, res) => {
  try {
    const creditProfile = creditService.latestByFarm(req.params.farmId);
    if (!creditProfile) {
      return res.status(404).json({ message: "No credit score generated yet." });
    }
    return res.json({ creditProfile });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});
