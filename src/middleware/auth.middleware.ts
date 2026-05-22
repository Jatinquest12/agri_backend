import type { NextFunction, Request, Response } from "express";
import { authService } from "../modules/auth/auth.service";
import type { UserRole } from "../types/domain";

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await authService.requireUserFromAccessToken(
      req.headers.authorization,
    );
    req.user = {
      id: user.id,
      role: user.role,
      phone: user.phone,
    };
    next();
  } catch (error) {
    res.status(401).json({ message: (error as Error).message });
  }
};

export function requireRoles(...allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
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
