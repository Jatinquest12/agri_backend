"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.apiRouter = void 0;
const express_1 = require("express");
const audit_middleware_1 = require("../middleware/audit.middleware");
const credit_service_1 = require("../modules/credit/credit.service");
const credit_routes_1 = require("../modules/credit/credit.routes");
const farm_routes_1 = require("../modules/farms/farm.routes");
const insurance_routes_1 = require("../modules/insurance/insurance.routes");
const monitoring_routes_1 = require("../modules/monitoring/monitoring.routes");
const poa_routes_1 = require("../modules/poa/poa.routes");
const traceability_routes_1 = require("../modules/traceability/traceability.routes");
const workflow_routes_1 = require("../modules/workflow/workflow.routes");
const auth_routes_1 = require("../modules/auth/auth.routes");
const ingestion_routes_1 = require("../modules/ingestion/ingestion.routes");
const proof_routes_1 = require("../modules/proof/proof.routes");
const analytics_routes_1 = require("../modules/analytics/analytics.routes");
const aliases_routes_1 = require("./aliases.routes");
const files_routes_1 = require("../modules/files/files.routes");
const notifications_routes_1 = require("../modules/notifications/notifications.routes");
const audit_routes_1 = require("../modules/audit/audit.routes");
const blockchain_routes_1 = require("../modules/blockchain/blockchain.routes");
exports.apiRouter = (0, express_1.Router)();
exports.apiRouter.use(audit_middleware_1.auditHttpMiddleware);
exports.apiRouter.get("/", (_req, res) => {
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
        ],
    });
});
exports.apiRouter.get("/farmer/:farmerId/credit-profile", (req, res) => {
    try {
        const credit_profile = credit_service_1.creditService.generateForFarmer(req.params.farmerId);
        return res.json({ credit_profile });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.apiRouter.use("/auth", auth_routes_1.authRouter);
exports.apiRouter.use("/farms", farm_routes_1.farmRouter);
exports.apiRouter.use("/ingestion", ingestion_routes_1.ingestionRouter);
exports.apiRouter.use("/", aliases_routes_1.aliasesRouter);
exports.apiRouter.use("/proof", proof_routes_1.proofRouter);
exports.apiRouter.use("/analytics", analytics_routes_1.analyticsRouter);
exports.apiRouter.use("/files", files_routes_1.filesRouter);
exports.apiRouter.use("/notifications", notifications_routes_1.notificationsRouter);
exports.apiRouter.use("/audit", audit_routes_1.auditRouter);
exports.apiRouter.use("/blockchain", blockchain_routes_1.blockchainRouter);
exports.apiRouter.use("/monitoring", monitoring_routes_1.monitoringRouter);
exports.apiRouter.use("/poa", poa_routes_1.poaRouter);
exports.apiRouter.use("/insurance", insurance_routes_1.insuranceRouter);
exports.apiRouter.use("/credit", credit_routes_1.creditRouter);
exports.apiRouter.use("/traceability", traceability_routes_1.traceabilityRouter);
exports.apiRouter.use("/workflow", workflow_routes_1.workflowRouter);
