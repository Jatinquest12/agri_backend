"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signAccessToken = signAccessToken;
exports.signRefreshToken = signRefreshToken;
exports.verifyAccessToken = verifyAccessToken;
exports.verifyRefreshToken = verifyRefreshToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const getSecret = () => process.env.JWT_SECRET ?? "dev-only-change-me-in-production";
const accessTtl = process.env.JWT_ACCESS_TTL ?? "15m";
const refreshTtl = process.env.JWT_REFRESH_TTL ?? "7d";
function signAccessToken(user) {
    const payload = {
        sub: user.id,
        role: user.role,
        phone: user.phone,
        typ: "access",
    };
    return jsonwebtoken_1.default.sign(payload, getSecret(), { expiresIn: accessTtl });
}
function signRefreshToken(userId, sessionId) {
    const payload = {
        sub: userId,
        sid: sessionId,
        typ: "refresh",
    };
    return jsonwebtoken_1.default.sign(payload, getSecret(), { expiresIn: refreshTtl });
}
function verifyAccessToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, getSecret());
    if (typeof decoded !== "object" || decoded === null) {
        throw new Error("Invalid token payload");
    }
    const d = decoded;
    if (d.typ !== "access" || typeof d.sub !== "string" || typeof d.role !== "string") {
        throw new Error("Invalid access token");
    }
    return {
        sub: d.sub,
        role: d.role,
        phone: String(d.phone ?? ""),
        typ: "access",
    };
}
function verifyRefreshToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, getSecret());
    if (typeof decoded !== "object" || decoded === null) {
        throw new Error("Invalid token payload");
    }
    const d = decoded;
    if (d.typ !== "refresh" || typeof d.sub !== "string" || typeof d.sid !== "string") {
        throw new Error("Invalid refresh token");
    }
    return { sub: d.sub, sid: d.sid, typ: "refresh" };
}
