"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationsRouter = void 0;
const express_1 = require("express");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const notifications_service_1 = require("./notifications.service");
exports.notificationsRouter = (0, express_1.Router)();
exports.notificationsRouter.post("/send", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin", "farmer", "agronomist"), (req, res) => {
    try {
        const channel = String(req.body?.channel ?? "");
        const to = String(req.body?.to ?? "");
        const template = String(req.body?.template ?? "generic");
        const body = String(req.body?.body ?? "");
        if (!["sms", "email", "push"].includes(channel) || !to) {
            return res.status(400).json({
                message: "channel (sms|email|push) and to are required",
            });
        }
        const job = notifications_service_1.notificationsService.send({
            channel,
            to,
            template,
            body,
        });
        return res.status(201).json({ job });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.notificationsRouter.get("/outbox", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin"), (req, res) => {
    const limit = Number(req.query.limit ?? 50);
    return res.json({ jobs: notifications_service_1.notificationsService.listRecent(limit) });
});
