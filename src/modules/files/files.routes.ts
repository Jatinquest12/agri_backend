import { Router } from "express";
import { store } from "../../data/store";
import { requireAuth } from "../../middleware/auth.middleware";
import { filesService } from "./files.service";

export const filesRouter = Router();
const paramAsString = (v: string | string[]): string =>
  Array.isArray(v) ? v[0] : v;

filesRouter.post("/upload/init", requireAuth, (req, res) => {
  try {
    const logical_name = String(req.body?.logical_name ?? "upload.bin");
    const mime_type = String(req.body?.mime_type ?? "application/octet-stream");
    const ticket = filesService.initUpload({
      owner_user_id: req.user!.id,
      logical_name,
      mime_type,
    });
    return res.status(201).json(ticket);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

/** Raw upload endpoint (signed URL target). Client PUT/POST body as bytes — MVP uses JSON base64 on complete instead. */
filesRouter.put("/raw/:uploadId", (req, res) => {
  try {
    const exp = Number(req.query.exp ?? 0);
    const sig = String(req.query.sig ?? "");
    const uploadId = paramAsString(req.params.uploadId);
    filesService.assertUploadAuthorized(uploadId, exp, sig);
    return res.json({
      message:
        "Signature valid. For MVP, send base64 to POST /api/files/upload/:uploadId/complete instead of raw body here.",
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

filesRouter.post("/upload/:uploadId/complete", requireAuth, async (req, res) => {
  try {
    const uploadId = paramAsString(req.params.uploadId);
    if (store.pendingUploadTickets.get(uploadId)?.owner_user_id !== req.user!.id) {
      return res.status(403).json({ message: "Upload does not belong to this user." });
    }
    const content_base64 = String(req.body?.content_base64 ?? "");
    if (!content_base64) {
      return res.status(400).json({ message: "content_base64 required" });
    }
    const result = await filesService.completeUpload(uploadId, content_base64);
    return res.status(201).json(result);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

filesRouter.get("/:assetId/versions", requireAuth, (req, res) => {
  const assetId = paramAsString(req.params.assetId);
  const asset = store.fileAssets.get(assetId);
  if (!asset) {
    return res.status(404).json({ message: "Not found" });
  }
  if (asset.owner_user_id !== req.user!.id && req.user!.role !== "admin") {
    return res.status(403).json({ message: "Forbidden" });
  }
  const versions = store.fileVersionsByAssetId.get(assetId) ?? [];
  return res.json({ asset, versions });
});

filesRouter.get("/:assetId/download", requireAuth, (req, res) => {
  try {
    const assetId = paramAsString(req.params.assetId);
    const version = Number(req.query.version ?? 1);
    const payload = filesService.getDownloadDescriptor({
      asset_id: assetId,
      version,
      requester_id: req.user!.id,
      requester_role: req.user!.role,
    });
    return res.json(payload);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

filesRouter.patch("/:assetId/lifecycle", requireAuth, (req, res) => {
  try {
    const assetId = paramAsString(req.params.assetId);
    const lifecycle = String(req.body?.lifecycle ?? "") as
      | "active"
      | "archived"
      | "deleted";
    if (!["active", "archived", "deleted"].includes(lifecycle)) {
      return res.status(400).json({ message: "Invalid lifecycle" });
    }
    const asset = filesService.setLifecycle(
      assetId,
      req.user!.id,
      req.user!.role,
      lifecycle,
    );
    return res.json({ asset });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});
