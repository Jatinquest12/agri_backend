import { Router } from "express";
import { traceabilityService } from "./traceability.service";

export const traceabilityRouter = Router();

traceabilityRouter.post("/:farmId/products/tag", (req, res) => {
  const { product_name, batch_number } = req.body;
  if (!product_name || !batch_number) {
    return res
      .status(400)
      .json({ message: "Required fields: product_name, batch_number" });
  }

  try {
    const traceability = traceabilityService.tagProduct(req.params.farmId, {
      product_name,
      batch_number,
    });
    return res.status(201).json({
      message: "Marketplace QR token generated and linked to proof hash.",
      traceability,
      verification_url: `/api/traceability/scan/${traceability.qr_token}`,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

traceabilityRouter.get("/:farmId/latest", (req, res) => {
  try {
    const traceability = traceabilityService.latestByFarm(req.params.farmId);
    if (!traceability) {
      return res.status(404).json({ message: "No traceability record issued." });
    }
    return res.json({ traceability });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

traceabilityRouter.get("/scan/:token", async (req, res) => {
  const verification = await traceabilityService.verifyByToken(req.params.token);
  if (!verification) {
    return res.status(404).json({ message: "Invalid or unknown traceability token." });
  }
  return res.json(verification);
});
