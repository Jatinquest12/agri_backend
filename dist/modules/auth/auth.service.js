"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authService = void 0;
const crypto_1 = require("crypto");
const connection_1 = require("../../db/connection");
const session_repository_1 = require("../../db/repositories/session.repository");
const user_repository_1 = require("../../db/repositories/user.repository");
const store_1 = require("../../data/store");
const jwt_1 = require("../../lib/jwt");
const sms_provider_1 = require("../../integrations/providers/sms.provider");
const normalizePhone = (raw) => {
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 8) {
        throw new Error("Phone number too short.");
    }
    return digits.startsWith("0") ? digits.replace(/^0+/, "") : digits;
};
const hashOtp = (code) => (0, crypto_1.createHash)("sha256").update(code.trim()).digest("hex");
const demoPhone = () => {
    const raw = process.env.DEMO_PHONE?.trim();
    return raw ? normalizePhone(raw) : undefined;
};
const assertDemoPhoneAllowed = (phone) => {
    const allowed = demoPhone();
    if (allowed && phone !== allowed) {
        throw new Error(`Demo login: use mobile number ${allowed}.`);
    }
};
const resolveRoleForPhone = (phone) => {
    const raw = process.env.ADMIN_PHONES ?? "";
    const admins = raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => normalizePhone(s));
    return admins.includes(phone) ? "admin" : "farmer";
};
const newUserId = () => (0, connection_1.isDatabaseEnabled)()
    ? `user-${(0, crypto_1.randomUUID)()}`
    : store_1.store.nextId("user");
const newSessionId = () => (0, connection_1.isDatabaseEnabled)()
    ? `ses-${(0, crypto_1.randomUUID)()}`
    : store_1.store.nextId("session");
exports.authService = {
    async requestOtp(phoneRaw) {
        const phone = normalizePhone(phoneRaw);
        assertDemoPhoneAllowed(phone);
        const fixedOtp = process.env.DEMO_OTP?.trim();
        const code = fixedOtp ?? String((0, crypto_1.randomInt)(100000, 999999));
        if (fixedOtp) {
            // eslint-disable-next-line no-console
            console.log(`[agri_backend OTP] ${phone} code=${code} (DEMO_OTP)`);
        }
        else {
            // eslint-disable-next-line no-console
            console.log(`[agri_backend OTP] ${phone} code=${code}`);
            void (0, sms_provider_1.sendOtpSms)(phone, code);
        }
        const expiresAt = Date.now() + 5 * 60 * 1000;
        store_1.store.otpChallenges.set(phone, {
            codeHash: hashOtp(code),
            expiresAt,
            attempts: 0,
        });
        return {
            message: fixedOtp
                ? "OTP issued (demo mode)."
                : "OTP issued. Set DEMO_OTP for a fixed code in dev.",
            expires_in_seconds: 300,
        };
    },
    async verifyOtp(phoneRaw, code) {
        const phone = normalizePhone(phoneRaw);
        assertDemoPhoneAllowed(phone);
        const ch = store_1.store.otpChallenges.get(phone);
        if (!ch || ch.expiresAt < Date.now()) {
            throw new Error("OTP expired or not requested.");
        }
        if (ch.attempts >= 8) {
            throw new Error("Too many invalid attempts.");
        }
        ch.attempts += 1;
        const digest = hashOtp(code);
        const a = Buffer.from(digest, "hex");
        const b = Buffer.from(ch.codeHash, "hex");
        if (a.length !== b.length || !(0, crypto_1.timingSafeEqual)(a, b)) {
            throw new Error("Invalid OTP.");
        }
        store_1.store.otpChallenges.delete(phone);
        let user;
        if ((0, connection_1.isDatabaseEnabled)()) {
            user = (await user_repository_1.userRepository.findByPhone(phone)) ?? undefined;
            if (!user) {
                const role = resolveRoleForPhone(phone);
                user = {
                    id: newUserId(),
                    phone,
                    role,
                    created_at: new Date().toISOString(),
                };
                await user_repository_1.userRepository.insert(user);
            }
        }
        else {
            let userId = store_1.store.usersByPhone.get(phone);
            if (!userId) {
                const role = resolveRoleForPhone(phone);
                const u = {
                    id: newUserId(),
                    phone,
                    role,
                    created_at: new Date().toISOString(),
                };
                store_1.store.usersById.set(u.id, u);
                store_1.store.usersByPhone.set(phone, u.id);
                userId = u.id;
            }
            user = store_1.store.usersById.get(userId);
        }
        if (!user) {
            throw new Error("User record missing.");
        }
        const sessionId = newSessionId();
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const session = {
            id: sessionId,
            user_id: user.id,
            expires_at: expiresAt,
            created_at: new Date().toISOString(),
        };
        if ((0, connection_1.isDatabaseEnabled)()) {
            await session_repository_1.sessionRepository.insert(session);
        }
        else {
            store_1.store.refreshSessionsById.set(sessionId, session);
        }
        return {
            access_token: (0, jwt_1.signAccessToken)(user),
            refresh_token: (0, jwt_1.signRefreshToken)(user.id, sessionId),
            expires_in: process.env.JWT_ACCESS_TTL ?? "15m",
            user,
        };
    },
    async refresh(refreshToken) {
        const claims = (0, jwt_1.verifyRefreshToken)(refreshToken);
        if ((0, connection_1.isDatabaseEnabled)()) {
            const session = await session_repository_1.sessionRepository.findValid(claims.sid);
            if (!session || session.user_id !== claims.sub) {
                throw new Error("Invalid session.");
            }
            const user = await user_repository_1.userRepository.findById(claims.sub);
            if (!user) {
                throw new Error("User not found.");
            }
            await session_repository_1.sessionRepository.revoke(claims.sid);
            const sessionId = newSessionId();
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
            const nextSession = {
                id: sessionId,
                user_id: user.id,
                expires_at: expiresAt,
                created_at: new Date().toISOString(),
            };
            await session_repository_1.sessionRepository.insert(nextSession);
            return {
                access_token: (0, jwt_1.signAccessToken)(user),
                refresh_token: (0, jwt_1.signRefreshToken)(user.id, sessionId),
                expires_in: process.env.JWT_ACCESS_TTL ?? "15m",
                user,
            };
        }
        if (store_1.store.revokedRefreshSessionIds.has(claims.sid)) {
            throw new Error("Session revoked.");
        }
        const session = store_1.store.refreshSessionsById.get(claims.sid);
        if (!session || session.user_id !== claims.sub) {
            throw new Error("Invalid session.");
        }
        if (new Date(session.expires_at).getTime() < Date.now()) {
            throw new Error("Session expired.");
        }
        const user = store_1.store.usersById.get(claims.sub);
        if (!user) {
            throw new Error("User not found.");
        }
        store_1.store.revokedRefreshSessionIds.add(claims.sid);
        store_1.store.refreshSessionsById.delete(claims.sid);
        const sessionId = newSessionId();
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        store_1.store.refreshSessionsById.set(sessionId, {
            id: sessionId,
            user_id: user.id,
            expires_at: expiresAt,
            created_at: new Date().toISOString(),
        });
        return {
            access_token: (0, jwt_1.signAccessToken)(user),
            refresh_token: (0, jwt_1.signRefreshToken)(user.id, sessionId),
            expires_in: process.env.JWT_ACCESS_TTL ?? "15m",
            user,
        };
    },
    async logout(refreshToken) {
        try {
            const claims = (0, jwt_1.verifyRefreshToken)(refreshToken);
            if ((0, connection_1.isDatabaseEnabled)()) {
                await session_repository_1.sessionRepository.revoke(claims.sid);
            }
            else {
                store_1.store.revokedRefreshSessionIds.add(claims.sid);
                store_1.store.refreshSessionsById.delete(claims.sid);
            }
        }
        catch {
            /* ignore malformed token */
        }
    },
    async requireUserFromAccessToken(authorizationHeader) {
        if (!authorizationHeader?.startsWith("Bearer ")) {
            throw new Error("Missing bearer token.");
        }
        const token = authorizationHeader.slice("Bearer ".length).trim();
        const claims = (0, jwt_1.verifyAccessToken)(token);
        if ((0, connection_1.isDatabaseEnabled)()) {
            const user = await user_repository_1.userRepository.findById(claims.sub);
            if (!user) {
                throw new Error("User not found.");
            }
            if (user.role !== claims.role || user.phone !== claims.phone) {
                throw new Error("Token stale.");
            }
            return user;
        }
        const user = store_1.store.usersById.get(claims.sub);
        if (!user) {
            throw new Error("User not found.");
        }
        if (user.role !== claims.role || user.phone !== claims.phone) {
            throw new Error("Token stale.");
        }
        return user;
    },
    async getUserById(id) {
        if ((0, connection_1.isDatabaseEnabled)()) {
            return user_repository_1.userRepository.findById(id);
        }
        return store_1.store.usersById.get(id) ?? null;
    },
};
