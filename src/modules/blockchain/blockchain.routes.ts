import { Router } from "express";
import { getBlockchainStatus } from "./blockchain.service";

export const blockchainRouter = Router();

/**
 * Public (no auth) — useful for admin UI + ops to confirm Fabric gateway + chaincode.
 */
blockchainRouter.get("/status", async (_req, res) => {
  try {
    const status = await getBlockchainStatus();
    return res.json(status);
  } catch (error) {
    return res.status(500).json({
      message: (error as Error).message,
    });
  }
});
