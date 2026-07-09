import { store } from "../../data/store";
import type { CommodityTokenRecord } from "../../types/domain";
import {
  recordBlockchainTx,
  getTokenOnChain,
} from "../../utils/blockchain";
import { farmService } from "../farms/farm.service";
import { sha256 } from "../../utils/crypto";

const tokenStore = new Map<string, CommodityTokenRecord>();

export const marketplaceService = {
  /**
   * Mint a new commodity token linked to a farm harvest.
   * Calls MarketplaceContract.MintToken on Fabric.
   */
  async mintToken(params: {
    farm_id: string;
    harvest_ref: string;
    batch_hash: string;
    owner_did_hash: string;
    qr_code_ref: string;
  }): Promise<CommodityTokenRecord> {
    farmService.getById(params.farm_id);

    const tokenId = `tok-${params.farm_id}-${Date.now()}`;
    const now = new Date().toISOString();

    const tx = await recordBlockchainTx("mintToken", {
      token_id: tokenId,
      farm_id: params.farm_id,
      harvest_ref: params.harvest_ref,
      batch_hash: params.batch_hash,
      owner_did_hash: params.owner_did_hash,
      qr_code_ref: params.qr_code_ref,
    });

    const record: CommodityTokenRecord = {
      token_id: tokenId,
      farm_id: params.farm_id,
      harvest_ref: params.harvest_ref,
      batch_hash: params.batch_hash,
      owner_did_hash: params.owner_did_hash,
      status: "ACTIVE",
      qr_code_ref: params.qr_code_ref,
      minted_at: now,
      updated_at: now,
      last_tx_id: tx.tx_id,
      blockchain_tx_id: tx.tx_id,
    };

    tokenStore.set(tokenId, record);
    return record;
  },

  /**
   * Initiate an HTLC transfer: locks the token until the buyer
   * reveals the pre-image secret via claimTransfer.
   * Calls MarketplaceContract.TransferToken on Fabric.
   *
   * htlcHashLock must be the hex-encoded SHA-256 of the secret.
   */
  async transferToken(params: {
    token_id: string;
    to_owner_did_hash: string;
    htlc_hash_lock: string;
  }): Promise<{ tx_id: string }> {
    const tx = await recordBlockchainTx("transferToken", {
      token_id: params.token_id,
      to_owner_did_hash: params.to_owner_did_hash,
      htlc_hash_lock: params.htlc_hash_lock,
    });

    const rec = tokenStore.get(params.token_id);
    if (rec) {
      rec.status = "LOCKED";
      rec.updated_at = new Date().toISOString();
      rec.last_tx_id = tx.tx_id;
    }

    return { tx_id: tx.tx_id };
  },

  /**
   * Complete the HTLC transfer by revealing the plain-text secret.
   * The chaincode verifies it against the stored hash lock.
   * Calls MarketplaceContract.ClaimTransfer on Fabric.
   */
  async claimTransfer(params: {
    token_id: string;
    htlc_secret: string;
  }): Promise<{ tx_id: string }> {
    const tx = await recordBlockchainTx("claimTransfer", {
      token_id: params.token_id,
      htlc_secret: params.htlc_secret,
    });

    const rec = tokenStore.get(params.token_id);
    if (rec) {
      rec.status = "ACTIVE";
      rec.updated_at = new Date().toISOString();
      rec.last_tx_id = tx.tx_id;
    }

    return { tx_id: tx.tx_id };
  },

  /**
   * Government/authority recall of a token.
   * Calls MarketplaceContract.RecallToken on Fabric.
   */
  async recallToken(params: {
    token_id: string;
    recall_reason: string;
  }): Promise<{ tx_id: string }> {
    const tx = await recordBlockchainTx("recallToken", {
      token_id: params.token_id,
      recall_reason: params.recall_reason,
    });

    const rec = tokenStore.get(params.token_id);
    if (rec) {
      rec.status = "RECALLED";
      rec.updated_at = new Date().toISOString();
      rec.last_tx_id = tx.tx_id;
    }

    return { tx_id: tx.tx_id };
  },

  /**
   * Get the on-chain commodity token record (evaluate, no new tx).
   * Calls MarketplaceContract.GetTokenProof on Fabric.
   */
  async getToken(
    tokenId: string,
  ): Promise<CommodityTokenRecord | Record<string, unknown> | undefined> {
    const local = tokenStore.get(tokenId);
    const onChain = await getTokenOnChain(tokenId);
    // Prefer on-chain truth; fall back to local cache.
    return onChain ?? local;
  },

  /** List all locally tracked tokens (pageable in future). */
  listTokens(): CommodityTokenRecord[] {
    return Array.from(tokenStore.values());
  },

  /**
   * Helper: compute the HTLC hash lock for a given plain-text secret.
   * Consumers should call this to generate htlc_hash_lock before
   * calling transferToken.
   */
  hashSecret(secret: string): string {
    return sha256(secret);
  },
};
