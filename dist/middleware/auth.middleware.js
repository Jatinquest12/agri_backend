"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = void 0;
exports.requireRoles = requireRoles;
const auth_service_1 = require("../modules/auth/auth.service");
const requireAuth = async (req, res, next) => {
    try {
        const user = await auth_service_1.authService.requireUserFromAccessToken(req.headers.authorization);
        req.user = {
            id: user.id,
            role: user.role,
            phone: user.phone,
        };
        next();
    }
    catch (error) {
        res.status(401).json({ message: error.message });
    }
};
exports.requireAuth = requireAuth;
function requireRoles(...allowed) {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ message: "Unauthorized" });
            return;
        }
        if (!allowed.includes(req.user.role)) {
            res.status(403).json({ message: "Forbidden for this role." });
            return;
        }
        next();
    };
}
