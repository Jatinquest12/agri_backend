"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditHttpMiddleware = auditHttpMiddleware;
const crypto_1 = require("crypto");
const audit_service_1 = require("../modules/audit/audit.service");
function auditHttpMiddleware(req, res, next) {
    if (!req.requestId) {
        req.requestId = (0, crypto_1.randomBytes)(8).toString("hex");
    }
    const started = Date.now();
    res.on("finish", () => {
        audit_service_1.auditService.append({
            type: "api",
            action: `${req.method} ${req.originalUrl.split("?")[0]}`,
            resource: req.path,
            actor_user_id: req.user?.id,
            actor_role: req.user?.role,
            metadata: {
                status: res.statusCode,
                ms: Date.now() - started,
                request_id: req.requestId ?? "",
            },
        });
    });
    next();
}
