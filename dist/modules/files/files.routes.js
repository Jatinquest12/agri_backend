"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.filesRouter = void 0;
const express_1 = require("express");
const store_1 = require("../../data/store");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const files_service_1 = require("./files.service");
exports.filesRouter = (0, express_1.Router)();
const paramAsString = (v) => Array.isArray(v) ? v[0] : v;
exports.filesRouter.post("/upload/init", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const logical_name = String(req.body?.logical_name ?? "upload.bin");
        const mime_type = String(req.body?.mime_type ?? "application/octet-stream");
        const ticket = files_service_1.filesService.initUpload({
            owner_user_id: req.user.id,
            logical_name,
            mime_type,
        });
        return res.status(201).json(ticket);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
/** Raw upload endpoint (signed URL target). Client PUT/POST body as bytes — MVP uses JSON base64 on complete instead. */
exports.filesRouter.put("/raw/:uploadId", (req, res) => {
    try {
        const exp = Number(req.query.exp ?? 0);
        const sig = String(req.query.sig ?? "");
        const uploadId = paramAsString(req.params.uploadId);
        files_service_1.filesService.assertUploadAuthorized(uploadId, exp, sig);
        return res.json({
            message: "Signature valid. For MVP, send base64 to POST /api/files/upload/:uploadId/complete instead of raw body here.",
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.filesRouter.post("/upload/:uploadId/complete", auth_middleware_1.requireAuth, async (req, res) => {
    try {
        const uploadId = paramAsString(req.params.uploadId);
        if (store_1.store.pendingUploadTickets.get(uploadId)?.owner_user_id !== req.user.id) {
            return res.status(403).json({ message: "Upload does not belong to this user." });
        }
        const content_base64 = String(req.body?.content_base64 ?? "");
        if (!content_base64) {
            return res.status(400).json({ message: "content_base64 required" });
        }
        const result = await files_service_1.filesService.completeUpload(uploadId, content_base64);
        return res.status(201).json(result);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.filesRouter.get("/:assetId/versions", auth_middleware_1.requireAuth, (req, res) => {
    const assetId = paramAsString(req.params.assetId);
    const asset = store_1.store.fileAssets.get(assetId);
    if (!asset) {
        return res.status(404).json({ message: "Not found" });
    }
    if (asset.owner_user_id !== req.user.id && req.user.role !== "admin") {
        return res.status(403).json({ message: "Forbidden" });
    }
    const versions = store_1.store.fileVersionsByAssetId.get(assetId) ?? [];
    return res.json({ asset, versions });
});
exports.filesRouter.get("/:assetId/download", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const assetId = paramAsString(req.params.assetId);
        const version = Number(req.query.version ?? 1);
        const payload = files_service_1.filesService.getDownloadDescriptor({
            asset_id: assetId,
            version,
            requester_id: req.user.id,
            requester_role: req.user.role,
        });
        return res.json(payload);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.filesRouter.patch("/:assetId/lifecycle", auth_middleware_1.requireAuth, (req, res) => {
    try {
        const assetId = paramAsString(req.params.assetId);
        const lifecycle = String(req.body?.lifecycle ?? "");
        if (!["active", "archived", "deleted"].includes(lifecycle)) {
            return res.status(400).json({ message: "Invalid lifecycle" });
        }
        const asset = files_service_1.filesService.setLifecycle(assetId, req.user.id, req.user.role, lifecycle);
        return res.json({ asset });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
