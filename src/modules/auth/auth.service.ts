import { createHash, randomInt, randomUUID, timingSafeEqual } from "crypto";
import { isDatabaseEnabled } from "../../db/connection";
import { sessionRepository } from "../../db/repositories/session.repository";
import { userRepository } from "../../db/repositories/user.repository";
import { store } from "../../data/store";
import type { AppUser, UserRole } from "../../types/domain";
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "../../lib/jwt";
import { sendOtpSms } from "../../integrations/providers/sms.provider";

const normalizePhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8) {
    throw new Error("Phone number too short.");
  }
  return digits.startsWith("0") ? digits.replace(/^0+/, "") : digits;
};

const hashOtp = (code: string): string =>
  createHash("sha256").update(code.trim()).digest("hex");

const demoPhone = (): string | undefined => {
  const raw = process.env.DEMO_PHONE?.trim();
  return raw ? normalizePhone(raw) : undefined;
};

const parseAdminPhones = (): string[] => {
  const raw = process.env.ADMIN_PHONES ?? "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => normalizePhone(s));
};

const parseAgronomistPhones = (): string[] => {
  const raw = process.env.AGRONOMIST_PHONES ?? "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => normalizePhone(s));
};

const assertDemoPhoneAllowed = (phone: string): void => {
  const allowedDemo = demoPhone();
  if (!allowedDemo) {
    return;
  }
  const alsoAllowed = [...parseAdminPhones(), ...parseAgronomistPhones()];
  if (phone === allowedDemo || alsoAllowed.includes(phone)) {
    return;
  }
  const hint = alsoAllowed.length
    ? `, or an admin/agronomist number (${alsoAllowed.join(", ")})`
    : "";
  throw new Error(`Demo login: use mobile number ${allowedDemo}${hint}.`);
};

const resolveRoleForPhone = (phone: string): UserRole => {
  if (parseAdminPhones().includes(phone)) {
    return "admin";
  }
  if (parseAgronomistPhones().includes(phone)) {
    return "agronomist";
  }
  return "farmer";
};

const syncUserRole = async (user: AppUser): Promise<AppUser> => {
  const role = resolveRoleForPhone(user.phone);
  if (user.role === role) {
    return user;
  }
  const updated = { ...user, role };
  if (isDatabaseEnabled()) {
    await userRepository.updateRole(user.id, role);
  } else {
    store.usersById.set(user.id, updated);
  }
  return updated;
};

const newUserId = (): string =>
  isDatabaseEnabled()
    ? `user-${randomUUID()}`
    : store.nextId("user");

const newSessionId = (): string =>
  isDatabaseEnabled()
    ? `ses-${randomUUID()}`
    : store.nextId("session");

export const authService = {
  async requestOtp(
    phoneRaw: string,
  ): Promise<{ message: string; expires_in_seconds: number }> {
    const phone = normalizePhone(phoneRaw);
    assertDemoPhoneAllowed(phone);
    const fixedOtp = process.env.DEMO_OTP?.trim();
    const code = fixedOtp ?? String(randomInt(100_000, 999_999));
    if (fixedOtp) {
      // eslint-disable-next-line no-console
      console.log(`[agri_backend OTP] ${phone} code=${code} (DEMO_OTP)`);
    } else {
      // eslint-disable-next-line no-console
      console.log(`[agri_backend OTP] ${phone} code=${code}`);
      void sendOtpSms(phone, code);
    }
    const expiresAt = Date.now() + 5 * 60 * 1000;
    store.otpChallenges.set(phone, {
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

  async verifyOtp(phoneRaw: string, code: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: string;
    user: AppUser;
  }> {
    const phone = normalizePhone(phoneRaw);
    assertDemoPhoneAllowed(phone);
    const ch = store.otpChallenges.get(phone);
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
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new Error("Invalid OTP.");
    }
    store.otpChallenges.delete(phone);

    const role = resolveRoleForPhone(phone);
    let user: AppUser | undefined;
    if (isDatabaseEnabled()) {
      user = (await userRepository.findByPhone(phone)) ?? undefined;
      if (!user) {
        user = {
          id: newUserId(),
          phone,
          role,
          created_at: new Date().toISOString(),
        };
        await userRepository.insert(user);
      } else if (user.role !== role) {
        user = { ...user, role };
        await userRepository.updateRole(user.id, role);
      }
    } else {
      let userId = store.usersByPhone.get(phone);
      if (!userId) {
        const u: AppUser = {
          id: newUserId(),
          phone,
          role,
          created_at: new Date().toISOString(),
        };
        store.usersById.set(u.id, u);
        store.usersByPhone.set(phone, u.id);
        userId = u.id;
      } else {
        const existing = store.usersById.get(userId)!;
        if (existing.role !== role) {
          const updated = { ...existing, role };
          store.usersById.set(userId, updated);
        }
      }
      user = store.usersById.get(userId!);
    }

    if (!user) {
      throw new Error("User record missing.");
    }
    user = await syncUserRole(user);

    const sessionId = newSessionId();
    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const session = {
      id: sessionId,
      user_id: user.id,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    };

    if (isDatabaseEnabled()) {
      await sessionRepository.insert(session);
    } else {
      store.refreshSessionsById.set(sessionId, session);
    }

    return {
      access_token: signAccessToken(user),
      refresh_token: signRefreshToken(user.id, sessionId),
      expires_in: process.env.JWT_ACCESS_TTL ?? "15m",
      user,
    };
  },

  async refresh(refreshToken: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: string;
    user: AppUser;
  }> {
    const claims = verifyRefreshToken(refreshToken);

    if (isDatabaseEnabled()) {
      const session = await sessionRepository.findValid(claims.sid);
      if (!session || session.user_id !== claims.sub) {
        throw new Error("Invalid session.");
      }
      const user = await userRepository.findById(claims.sub);
      if (!user) {
        throw new Error("User not found.");
      }
      const synced = await syncUserRole(user);
      await sessionRepository.revoke(claims.sid);

      const sessionId = newSessionId();
      const expiresAt = new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000,
      ).toISOString();
      const nextSession = {
        id: sessionId,
        user_id: user.id,
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      };
      await sessionRepository.insert(nextSession);

      return {
        access_token: signAccessToken(synced),
        refresh_token: signRefreshToken(synced.id, sessionId),
        expires_in: process.env.JWT_ACCESS_TTL ?? "15m",
        user: synced,
      };
    }

    if (store.revokedRefreshSessionIds.has(claims.sid)) {
      throw new Error("Session revoked.");
    }
    const session = store.refreshSessionsById.get(claims.sid);
    if (!session || session.user_id !== claims.sub) {
      throw new Error("Invalid session.");
    }
    if (new Date(session.expires_at).getTime() < Date.now()) {
      throw new Error("Session expired.");
    }
    const user = store.usersById.get(claims.sub);
    if (!user) {
      throw new Error("User not found.");
    }
    const synced = await syncUserRole(user);
    store.revokedRefreshSessionIds.add(claims.sid);
    store.refreshSessionsById.delete(claims.sid);

    const sessionId = newSessionId();
    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString();
    store.refreshSessionsById.set(sessionId, {
      id: sessionId,
      user_id: user.id,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    });

    return {
      access_token: signAccessToken(synced),
      refresh_token: signRefreshToken(synced.id, sessionId),
      expires_in: process.env.JWT_ACCESS_TTL ?? "15m",
      user: synced,
    };
  },

  async logout(refreshToken: string): Promise<void> {
    try {
      const claims = verifyRefreshToken(refreshToken);
      if (isDatabaseEnabled()) {
        await sessionRepository.revoke(claims.sid);
      } else {
        store.revokedRefreshSessionIds.add(claims.sid);
        store.refreshSessionsById.delete(claims.sid);
      }
    } catch {
      /* ignore malformed token */
    }
  },

  async requireUserFromAccessToken(
    authorizationHeader?: string,
  ): Promise<AppUser> {
    if (!authorizationHeader?.startsWith("Bearer ")) {
      throw new Error("Missing bearer token.");
    }
    const token = authorizationHeader.slice("Bearer ".length).trim();
    const claims = verifyAccessToken(token);

    if (isDatabaseEnabled()) {
      const user = await userRepository.findById(claims.sub);
      if (!user) {
        throw new Error("User not found.");
      }
      const synced = await syncUserRole(user);
      if (synced.role !== claims.role || synced.phone !== claims.phone) {
        throw new Error("Token stale.");
      }
      return synced;
    }

    const user = store.usersById.get(claims.sub);
    if (!user) {
      throw new Error("User not found.");
    }
    const synced = await syncUserRole(user);
    if (synced.role !== claims.role || synced.phone !== claims.phone) {
      throw new Error("Token stale.");
    }
    return synced;
  },

  async getUserById(id: string): Promise<AppUser | null> {
    if (isDatabaseEnabled()) {
      return userRepository.findById(id);
    }
    return store.usersById.get(id) ?? null;
  },
};
