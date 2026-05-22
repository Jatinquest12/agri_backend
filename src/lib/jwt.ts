import jwt from "jsonwebtoken";
import type { AppUser, UserRole } from "../types/domain";

const getSecret = (): string =>
  process.env.JWT_SECRET ?? "dev-only-change-me-in-production";

const accessTtl = process.env.JWT_ACCESS_TTL ?? "15m";
const refreshTtl = process.env.JWT_REFRESH_TTL ?? "7d";

export type AccessClaims = {
  sub: string;
  role: UserRole;
  phone: string;
  typ: "access";
};

export type RefreshClaims = {
  sub: string;
  sid: string;
  typ: "refresh";
};

export function signAccessToken(user: AppUser): string {
  const payload: AccessClaims = {
    sub: user.id,
    role: user.role,
    phone: user.phone,
    typ: "access",
  };
  return jwt.sign(payload, getSecret(), { expiresIn: accessTtl as jwt.SignOptions["expiresIn"] });
}

export function signRefreshToken(userId: string, sessionId: string): string {
  const payload: RefreshClaims = {
    sub: userId,
    sid: sessionId,
    typ: "refresh",
  };
  return jwt.sign(payload, getSecret(), { expiresIn: refreshTtl as jwt.SignOptions["expiresIn"] });
}

export function verifyAccessToken(token: string): AccessClaims {
  const decoded = jwt.verify(token, getSecret());
  if (typeof decoded !== "object" || decoded === null) {
    throw new Error("Invalid token payload");
  }
  const d = decoded as Record<string, unknown>;
  if (d.typ !== "access" || typeof d.sub !== "string" || typeof d.role !== "string") {
    throw new Error("Invalid access token");
  }
  return {
    sub: d.sub,
    role: d.role as UserRole,
    phone: String(d.phone ?? ""),
    typ: "access",
  };
}

export function verifyRefreshToken(token: string): RefreshClaims {
  const decoded = jwt.verify(token, getSecret());
  if (typeof decoded !== "object" || decoded === null) {
    throw new Error("Invalid token payload");
  }
  const d = decoded as Record<string, unknown>;
  if (d.typ !== "refresh" || typeof d.sub !== "string" || typeof d.sid !== "string") {
    throw new Error("Invalid refresh token");
  }
  return { sub: d.sub, sid: d.sid, typ: "refresh" };
}
