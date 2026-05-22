import { store } from "../../data/store";
import type { FileAsset, FileVersionRecord } from "../../types/domain";
import { encryptBuffer, decryptBuffer } from "../../lib/file-crypto";
import { sha256Buffer } from "../../utils/crypto";
import { signDownloadUrl, verifyDownloadUrl } from "../audit/audit.service";
import { putObject } from "../../integrations/object-storage";

type Pending = {
  asset_id: string;
  owner_user_id: string;
  expires_at: string;
  logical_name: string;
  mime_type: string;
};

export const filesService = {
  initUpload(params: {
    owner_user_id: string;
    logical_name: string;
    mime_type: string;
  }): {
    upload_id: string;
    asset_id: string;
    upload_url: string;
    headers: Record<string, string>;
    expires_at: string;
  } {
    const upload_id = store.nextId("upload");
    const asset_id = store.nextId("file");
    const expires_at = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const pending: Pending = {
      asset_id,
      owner_user_id: params.owner_user_id,
      expires_at,
      logical_name: params.logical_name,
      mime_type: params.mime_type,
    };
    store.pendingUploadTickets.set(upload_id, pending);
    const expSec = Math.floor(new Date(expires_at).getTime() / 1000);
    const path = `/api/files/raw/${upload_id}`;
    const sig = signDownloadUrl(path, expSec);
    const base =
      process.env.PUBLIC_API_BASE?.replace(/\/$/, "") ??
      `http://127.0.0.1:${process.env.PORT ?? 5000}`;
    const upload_url = `${base}${path}?exp=${expSec}&sig=${encodeURIComponent(sig)}`;
    return {
      upload_id,
      asset_id,
      upload_url,
      headers: {
        "Content-Type": params.mime_type,
        "X-Upload-Token": upload_id,
      },
      expires_at,
    };
  },

  assertUploadAuthorized(upload_id: string, exp: number, sig: string): Pending {
    const path = `/api/files/raw/${upload_id}`;
    if (!verifyDownloadUrl(path, exp, sig)) {
      throw new Error("Invalid or expired upload signature.");
    }
    const pending = store.pendingUploadTickets.get(upload_id);
    if (!pending) {
      throw new Error("Unknown upload id.");
    }
    if (new Date(pending.expires_at).getTime() < Date.now()) {
      throw new Error("Upload ticket expired.");
    }
    return pending;
  },

  async completeUpload(
    upload_id: string,
    content_base64: string,
  ): Promise<{ asset: FileAsset; version: FileVersionRecord }> {
    const pending = store.pendingUploadTickets.get(upload_id);
    if (!pending) {
      throw new Error("Unknown upload id.");
    }
    if (new Date(pending.expires_at).getTime() < Date.now()) {
      throw new Error("Upload ticket expired.");
    }
    const plain = Buffer.from(content_base64, "base64");
    const enc = encryptBuffer(plain);
    const now = new Date().toISOString();
    const content_hash = sha256Buffer(plain);
    const storageKey = `files/${pending.asset_id}/v1.enc`;
    const stored = await putObject(
      storageKey,
      enc.ciphertext,
      pending.mime_type,
    );
    const version: FileVersionRecord = {
      version: 1,
      storage_key: stored.uri,
      ciphertext_hex: enc.ciphertext.toString("hex"),
      iv_hex: enc.iv.toString("hex"),
      auth_tag_hex: enc.authTag.toString("hex"),
      content_hash,
      size_bytes: plain.length,
      created_at: now,
    };
    const asset: FileAsset = {
      id: pending.asset_id,
      owner_user_id: pending.owner_user_id,
      logical_name: pending.logical_name,
      mime_type: pending.mime_type,
      latest_version: 1,
      lifecycle: "active",
      created_at: now,
      updated_at: now,
    };
    store.fileAssets.set(asset.id, asset);
    store.fileVersionsByAssetId.set(asset.id, [version]);
    store.pendingUploadTickets.delete(upload_id);
    return { asset, version };
  },

  addVersion(asset_id: string, owner_user_id: string, content_base64: string): FileVersionRecord {
    const asset = store.fileAssets.get(asset_id);
    if (!asset || asset.owner_user_id !== owner_user_id) {
      throw new Error("Asset not found or access denied.");
    }
    const plain = Buffer.from(content_base64, "base64");
    const enc = encryptBuffer(plain);
    const now = new Date().toISOString();
    const nextVersion = asset.latest_version + 1;
    const rec: FileVersionRecord = {
      version: nextVersion,
      storage_key: `memory://${asset_id}/v${nextVersion}`,
      ciphertext_hex: enc.ciphertext.toString("hex"),
      iv_hex: enc.iv.toString("hex"),
      auth_tag_hex: enc.authTag.toString("hex"),
      content_hash: sha256Buffer(plain),
      size_bytes: plain.length,
      created_at: now,
    };
    const versions = store.fileVersionsByAssetId.get(asset_id) ?? [];
    versions.push(rec);
    store.fileVersionsByAssetId.set(asset_id, versions);
    asset.latest_version = nextVersion;
    asset.updated_at = now;
    store.fileAssets.set(asset_id, asset);
    return rec;
  },

  getDownloadDescriptor(params: {
    asset_id: string;
    version: number;
    requester_id: string;
    requester_role: import("../../types/domain").UserRole;
  }): { content_base64: string; mime_type: string; logical_name: string } {
    const asset = store.fileAssets.get(params.asset_id);
    if (!asset) {
      throw new Error("Asset not found.");
    }
    const allowed =
      params.requester_role === "admin" ||
      asset.owner_user_id === params.requester_id;
    if (!allowed) {
      throw new Error("Access denied.");
    }
    const versions = store.fileVersionsByAssetId.get(params.asset_id) ?? [];
    const v = versions.find((x) => x.version === params.version);
    if (!v) {
      throw new Error("Version not found.");
    }
    const blob = {
      ciphertext: Buffer.from(v.ciphertext_hex, "hex"),
      iv: Buffer.from(v.iv_hex, "hex"),
      authTag: Buffer.from(v.auth_tag_hex, "hex"),
    };
    const plain = decryptBuffer(blob);
    return {
      content_base64: plain.toString("base64"),
      mime_type: asset.mime_type,
      logical_name: asset.logical_name,
    };
  },

  setLifecycle(
    asset_id: string,
    owner_user_id: string,
    role: import("../../types/domain").UserRole,
    lifecycle: FileAsset["lifecycle"],
  ): FileAsset {
    const asset = store.fileAssets.get(asset_id);
    if (!asset) {
      throw new Error("Asset not found.");
    }
    if (role !== "admin" && asset.owner_user_id !== owner_user_id) {
      throw new Error("Access denied.");
    }
    asset.lifecycle = lifecycle;
    asset.updated_at = new Date().toISOString();
    store.fileAssets.set(asset_id, asset);
    return asset;
  },
};
