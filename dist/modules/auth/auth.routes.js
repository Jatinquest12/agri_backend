"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRouter = void 0;
const express_1 = require("express");
const auth_service_1 = require("./auth.service");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const audit_service_1 = require("../audit/audit.service");
exports.authRouter = (0, express_1.Router)();
exports.authRouter.post("/otp/request", async (req, res) => {
    try {
        const phone = String(req.body?.phone ?? "");
        if (!phone) {
            return res.status(400).json({ message: "phone required" });
        }
        const result = await auth_service_1.authService.requestOtp(phone);
        return res.json(result);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.authRouter.post("/otp/verify", async (req, res) => {
    try {
        const phone = String(req.body?.phone ?? "");
        const code = String(req.body?.code ?? "");
        if (!phone || !code) {
            return res.status(400).json({ message: "phone and code required" });
        }
        const tokens = await auth_service_1.authService.verifyOtp(phone, code);
        audit_service_1.auditService.append({
            type: "user_activity",
            action: "login_otp",
            actor_user_id: tokens.user.id,
            actor_role: tokens.user.role,
            metadata: { phone: tokens.user.phone },
        });
        return res.json(tokens);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.authRouter.post("/refresh", async (req, res) => {
    try {
        const refresh_token = String(req.body?.refresh_token ?? "");
        if (!refresh_token) {
            return res.status(400).json({ message: "refresh_token required" });
        }
        const tokens = await auth_service_1.authService.refresh(refresh_token);
        return res.json(tokens);
    }
    catch (error) {
        return res.status(401).json({ message: error.message });
    }
});
exports.authRouter.post("/logout", async (req, res) => {
    const refresh_token = String(req.body?.refresh_token ?? "");
    if (refresh_token) {
        await auth_service_1.authService.logout(refresh_token);
    }
    return res.json({ message: "Logged out" });
});
exports.authRouter.get("/me", auth_middleware_1.requireAuth, async (req, res) => {
    const user = await auth_service_1.authService.getUserById(req.user.id);
    return res.json({ user });
});
