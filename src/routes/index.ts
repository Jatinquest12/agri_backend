import { Router } from "express";
import { auditHttpMiddleware } from "../middleware/audit.middleware";
import { creditService } from "../modules/credit/credit.service";
import { creditRouter } from "../modules/credit/credit.routes";
import { farmRouter } from "../modules/farms/farm.routes";
import { insuranceRouter } from "../modules/insurance/insurance.routes";
import { monitoringRouter } from "../modules/monitoring/monitoring.routes";
import { poaRouter } from "../modules/poa/poa.routes";
import { traceabilityRouter } from "../modules/traceability/traceability.routes";
import { workflowRouter } from "../modules/workflow/workflow.routes";
import { authRouter } from "../modules/auth/auth.routes";
import { ingestionRouter } from "../modules/ingestion/ingestion.routes";
import { proofRouter } from "../modules/proof/proof.routes";
import { analyticsRouter } from "../modules/analytics/analytics.routes";
import { aliasesRouter } from "./aliases.routes";
import { filesRouter } from "../modules/files/files.routes";
import { notificationsRouter } from "../modules/notifications/notifications.routes";
import { auditRouter } from "../modules/audit/audit.routes";
import { blockchainRouter } from "../modules/blockchain/blockchain.routes";
import { satelliteRouter } from "../modules/satellite/satellite.routes";
import { marketplaceRouter } from "../modules/marketplace/marketplace.routes";

export const apiRouter = Router();

apiRouter.use(auditHttpMiddleware);

apiRouter.get("/", (_req, res) => {
  return res.json({
    service: "Agritrust Backend API",
    version: "1.0.0",
    modules: [
      "auth-otp-jwt-rbac",
      "farm-management",
      "data-ingestion",
      "proof-engine",
      "file-management",
      "notifications",
      "audit-logging",
      "analytics-dashboard",
      "farm-registration",
      "insurance-automation",
      "credit-scoring",
      "marketplace-traceability",
      "commodity-tokens",
    ],
  });
});

apiRouter.get("/farmer/:farmerId/credit-profile", async (req, res) => {
  try {
    const credit_profile = await creditService.generateForFarmer(req.params.farmerId);
    return res.json({ credit_profile });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

apiRouter.use("/auth", authRouter);
apiRouter.use("/farms", farmRouter);
apiRouter.use("/ingestion", ingestionRouter);
apiRouter.use("/", aliasesRouter);
apiRouter.use("/proof", proofRouter);
apiRouter.use("/analytics", analyticsRouter);
apiRouter.use("/files", filesRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/audit", auditRouter);
apiRouter.use("/blockchain", blockchainRouter);
apiRouter.use("/monitoring", monitoringRouter);
apiRouter.use("/satellite", satelliteRouter);
apiRouter.use("/poa", poaRouter);
apiRouter.use("/insurance", insuranceRouter);
apiRouter.use("/credit", creditRouter);
apiRouter.use("/traceability", traceabilityRouter);
apiRouter.use("/marketplace", marketplaceRouter);
apiRouter.use("/workflow", workflowRouter);
