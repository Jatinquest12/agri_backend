import { Router } from "express";
import { poaService } from "./poa.service";

export const poaRouter = Router();

poaRouter.post("/:farmId/generate", async (req, res) => {
  try {
    const proof = await poaService.generate(req.params.farmId);
    return res.status(201).json({
      message: "Proof object generated, hashed, stored, and anchored on blockchain.",
      proof,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

poaRouter.get("/:farmId/latest", (req, res) => {
  try {
    const proof = poaService.getLatest(req.params.farmId);
    if (!proof) {
      return res.status(404).json({ message: "No proof found." });
    }
    return res.json({ proof });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});
