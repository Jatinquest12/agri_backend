import { Router } from "express";
import { requireAuth, requireRoles } from "../../middleware/auth.middleware";
import { notificationsService } from "./notifications.service";

export const notificationsRouter = Router();

notificationsRouter.post(
  "/send",
  requireAuth,
  requireRoles("admin", "farmer", "agronomist"),
  (req, res) => {
    try {
      const channel = String(req.body?.channel ?? "") as
        | "sms"
        | "email"
        | "push";
      const to = String(req.body?.to ?? "");
      const template = String(req.body?.template ?? "generic");
      const body = String(req.body?.body ?? "");
      if (!["sms", "email", "push"].includes(channel) || !to) {
        return res.status(400).json({
          message: "channel (sms|email|push) and to are required",
        });
      }
      const job = notificationsService.send({
        channel,
        to,
        template,
        body,
      });
      return res.status(201).json({ job });
    } catch (error) {
      return res.status(400).json({ message: (error as Error).message });
    }
  },
);

notificationsRouter.get(
  "/outbox",
  requireAuth,
  requireRoles("admin"),
  (req, res) => {
    const limit = Number(req.query.limit ?? 50);
    return res.json({ jobs: notificationsService.listRecent(limit) });
  },
);
