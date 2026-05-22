import { Router } from "express";
import { requireAuth, requireRoles } from "../../middleware/auth.middleware";
import { analyticsService } from "./analytics.service";

export const analyticsRouter = Router();

analyticsRouter.get(
  "/dashboard",
  requireAuth,
  requireRoles("admin", "agronomist"),
  (_req, res) => {
    return res.json(analyticsService.dashboard());
  },
);

analyticsRouter.get("/farms/:farmId", requireAuth, (req, res) => {
  try {
    const farmId = Array.isArray(req.params.farmId)
      ? req.params.farmId[0]
      : req.params.farmId;
    return res.json(analyticsService.farmAnalytics(farmId));
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

analyticsRouter.get("/crops/trends", requireAuth, (_req, res) => {
  return res.json(analyticsService.cropTrends());
});
