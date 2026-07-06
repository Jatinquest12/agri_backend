"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditRouter = void 0;
const express_1 = require("express");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const audit_service_1 = require("./audit.service");
exports.auditRouter = (0, express_1.Router)();
exports.auditRouter.get("/logs", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin"), async (req, res) => {
    const type = req.query.type;
    const limit = Number(req.query.limit ?? 200);
    const logs = await audit_service_1.auditService.list({ type, limit });
    return res.json({ logs });
});
exports.auditRouter.post("/compliance", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin"), (req, res) => {
    const action = String(req.body?.action ?? "compliance_event");
    const metadata = (req.body?.metadata ?? {});
    const entry = audit_service_1.auditService.appendCompliance(action, metadata, {
        user_id: req.user.id,
        role: req.user.role,
    });
    return res.status(201).json({ entry });
});
