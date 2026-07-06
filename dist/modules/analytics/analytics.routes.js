"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsRouter = void 0;
const express_1 = require("express");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const analytics_service_1 = require("./analytics.service");
exports.analyticsRouter = (0, express_1.Router)();
exports.analyticsRouter.get("/dashboard", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin", "agronomist"), (_req, res) => {
    return res.json(analytics_service_1.analyticsService.dashboard());
});
exports.analyticsRouter.get("/farms/:farmId", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const farmId = Array.isArray(req.params.farmId)
            ? req.params.farmId[0]
            : req.params.farmId;
        return res.json(analytics_service_1.analyticsService.farmAnalytics(farmId));
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
exports.analyticsRouter.get("/crops/trends", auth_middleware_1.requireAuth, (_req, res) => {
    return res.json(analytics_service_1.analyticsService.cropTrends());
});
