import { Router } from "express";
import { requireAuth, requireRoles } from "../../middleware/auth.middleware";
import { auditService } from "./audit.service";

export const auditRouter = Router();

auditRouter.get(
  "/logs",
  requireAuth,
  requireRoles("admin"),
  async (req, res) => {
    const type = req.query.type as
      | "api"
      | "blockchain"
      | "user_activity"
      | "security"
      | "compliance"
      | undefined;
    const limit = Number(req.query.limit ?? 200);
    const logs = await auditService.list({ type, limit });
    return res.json({ logs });
  },
);

auditRouter.post(
  "/compliance",
  requireAuth,
  requireRoles("admin"),
  (req, res) => {
    const action = String(req.body?.action ?? "compliance_event");
    const metadata = (req.body?.metadata ?? {}) as Record<
      string,
      string | number | boolean
    >;
    const entry = auditService.appendCompliance(action, metadata, {
      user_id: req.user!.id,
      role: req.user!.role,
    });
    return res.status(201).json({ entry });
  },
);
