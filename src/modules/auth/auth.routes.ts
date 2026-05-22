import { Router } from "express";
import { authService } from "./auth.service";
import { requireAuth } from "../../middleware/auth.middleware";
import { auditService } from "../audit/audit.service";

export const authRouter = Router();

authRouter.post("/otp/request", async (req, res) => {
  try {
    const phone = String(req.body?.phone ?? "");
    if (!phone) {
      return res.status(400).json({ message: "phone required" });
    }
    const result = await authService.requestOtp(phone);
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

authRouter.post("/otp/verify", async (req, res) => {
  try {
    const phone = String(req.body?.phone ?? "");
    const code = String(req.body?.code ?? "");
    if (!phone || !code) {
      return res.status(400).json({ message: "phone and code required" });
    }
    const tokens = await authService.verifyOtp(phone, code);
    auditService.append({
      type: "user_activity",
      action: "login_otp",
      actor_user_id: tokens.user.id,
      actor_role: tokens.user.role,
      metadata: { phone: tokens.user.phone },
    });
    return res.json(tokens);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

authRouter.post("/refresh", async (req, res) => {
  try {
    const refresh_token = String(req.body?.refresh_token ?? "");
    if (!refresh_token) {
      return res.status(400).json({ message: "refresh_token required" });
    }
    const tokens = await authService.refresh(refresh_token);
    return res.json(tokens);
  } catch (error) {
    return res.status(401).json({ message: (error as Error).message });
  }
});

authRouter.post("/logout", async (req, res) => {
  const refresh_token = String(req.body?.refresh_token ?? "");
  if (refresh_token) {
    await authService.logout(refresh_token);
  }
  return res.json({ message: "Logged out" });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await authService.getUserById(req.user!.id);
  return res.json({ user });
});
