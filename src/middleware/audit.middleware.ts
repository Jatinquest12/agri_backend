import type { NextFunction, Request, Response } from "express";
import { randomBytes } from "crypto";
import { auditService } from "../modules/audit/audit.service";

export function auditHttpMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.requestId) {
    req.requestId = randomBytes(8).toString("hex");
  }
  const started = Date.now();
  res.on("finish", () => {
    auditService.append({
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
