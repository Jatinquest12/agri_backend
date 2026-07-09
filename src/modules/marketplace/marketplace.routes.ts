import { Router } from "express";
import { marketplaceService } from "./marketplace.service";

export const marketplaceRouter = Router();

/**
 * POST /marketplace/tokens/mint
 * Body: { farm_id, harvest_ref, batch_hash, owner_did_hash, qr_code_ref }
 * Calls MarketplaceContract.MintToken on Fabric.
 */
marketplaceRouter.post("/tokens/mint", async (req, res) => {
  const { farm_id, harvest_ref, batch_hash, owner_did_hash, qr_code_ref } =
    req.body as Record<string, string | undefined>;

  if (!farm_id || !harvest_ref || !batch_hash || !owner_did_hash || !qr_code_ref) {
    return res.status(400).json({
      message:
        "farm_id, harvest_ref, batch_hash, owner_did_hash, and qr_code_ref are required.",
    });
  }

  try {
    const token = await marketplaceService.mintToken({
      farm_id,
      harvest_ref,
      batch_hash,
      owner_did_hash,
      qr_code_ref,
    });
    return res.status(201).json({ message: "Token minted on-chain.", token });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * POST /marketplace/tokens/:tokenId/transfer
 * Body: { to_owner_did_hash, htlc_hash_lock }
 * Initiates an HTLC transfer on Fabric (token → LOCKED).
 */
marketplaceRouter.post("/tokens/:tokenId/transfer", async (req, res) => {
  const { to_owner_did_hash, htlc_hash_lock } = req.body as Record<
    string,
    string | undefined
  >;

  if (!to_owner_did_hash || !htlc_hash_lock) {
    return res.status(400).json({
      message: "to_owner_did_hash and htlc_hash_lock are required.",
    });
  }

  try {
    const result = await marketplaceService.transferToken({
      token_id: req.params.tokenId,
      to_owner_did_hash,
      htlc_hash_lock,
    });
    return res.json({ message: "Transfer initiated; token is now LOCKED.", ...result });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * POST /marketplace/tokens/:tokenId/claim
 * Body: { htlc_secret }
 * Completes the HTLC transfer by revealing the pre-image secret.
 */
marketplaceRouter.post("/tokens/:tokenId/claim", async (req, res) => {
  const { htlc_secret } = req.body as { htlc_secret?: string };

  if (!htlc_secret) {
    return res.status(400).json({ message: "htlc_secret is required." });
  }

  try {
    const result = await marketplaceService.claimTransfer({
      token_id: req.params.tokenId,
      htlc_secret,
    });
    return res.json({ message: "Transfer claimed; token is now ACTIVE.", ...result });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * POST /marketplace/tokens/:tokenId/recall
 * Body: { recall_reason }
 * Calls MarketplaceContract.RecallToken on Fabric.
 */
marketplaceRouter.post("/tokens/:tokenId/recall", async (req, res) => {
  const { recall_reason } = req.body as { recall_reason?: string };

  if (!recall_reason) {
    return res.status(400).json({ message: "recall_reason is required." });
  }

  try {
    const result = await marketplaceService.recallToken({
      token_id: req.params.tokenId,
      recall_reason,
    });
    return res.json({ message: "Token recalled on-chain.", ...result });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * GET /marketplace/tokens/:tokenId
 * Returns on-chain token record (Fabric evaluate, no tx).
 */
marketplaceRouter.get("/tokens/:tokenId", async (req, res) => {
  try {
    const token = await marketplaceService.getToken(req.params.tokenId);
    if (!token) {
      return res.status(404).json({ message: "Token not found." });
    }
    return res.json({ token });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/**
 * GET /marketplace/tokens
 * Lists all locally tracked tokens.
 */
marketplaceRouter.get("/tokens", (_req, res) => {
  return res.json({ tokens: marketplaceService.listTokens() });
});

/**
 * POST /marketplace/tokens/hash-secret
 * Body: { secret }
 * Helper: returns the SHA-256 hex that should be used as htlc_hash_lock.
 */
marketplaceRouter.post("/tokens/hash-secret", (req, res) => {
  const { secret } = req.body as { secret?: string };
  if (!secret) {
    return res.status(400).json({ message: "secret is required." });
  }
  return res.json({ htlc_hash_lock: marketplaceService.hashSecret(secret) });
});
