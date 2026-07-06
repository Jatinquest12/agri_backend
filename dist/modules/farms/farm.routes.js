"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.farmRouter = void 0;
const express_1 = require("express");
const qrcode_1 = __importDefault(require("qrcode"));
const farm_service_1 = require("./farm.service");
const auth_middleware_1 = require("../../middleware/auth.middleware");
exports.farmRouter = (0, express_1.Router)();
const paramAsString = (v) => Array.isArray(v) ? v[0] : v;
const allowedCropTypes = new Set([
    "wheat",
    "rice",
    "cotton",
    "maize",
    "sugarcane",
]);
exports.farmRouter.post("/register", async (req, res) => {
    const { farmer_name, aadhaar_id, land_survey_number, crop_type, land_area_acres, gps, } = req.body;
    if (!farmer_name ||
        !aadhaar_id ||
        !land_survey_number ||
        !crop_type ||
        typeof land_area_acres !== "number" ||
        !gps ||
        typeof gps.latitude !== "number" ||
        typeof gps.longitude !== "number") {
        return res.status(400).json({
            message: "Required fields: farmer_name, aadhaar_id, land_survey_number, crop_type, land_area_acres, gps.latitude, gps.longitude",
        });
    }
    if (!allowedCropTypes.has(crop_type)) {
        return res.status(400).json({
            message: "crop_type must be one of: wheat, rice, cotton, maize, sugarcane",
        });
    }
    try {
        const registration = await farm_service_1.farmService.register({
            farmer_name,
            aadhaar_id,
            land_survey_number,
            crop_type,
            land_area_acres,
            gps,
        });
        return res.status(201).json({
            message: "Farm verified with government registry, metadata persisted, and blockchain anchor created.",
            ...registration,
        });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.farmRouter.post("/geojson/validate", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin", "agronomist", "farmer"), (req, res) => {
    try {
        const result = farm_service_1.farmService.validateGeoJsonPolygon(req.body?.geojson);
        if (!result.ok) {
            return res.status(400).json({ valid: false, error: result.error });
        }
        return res.json({ valid: true, feature: result.feature });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.farmRouter.post("/duplicate-check", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin", "agronomist", "farmer"), (req, res) => {
    try {
        const aadhaar_id = String(req.body?.aadhaar_id ?? "");
        const land_survey_number = String(req.body?.land_survey_number ?? "");
        if (!aadhaar_id || !land_survey_number) {
            return res.status(400).json({
                message: "aadhaar_id and land_survey_number required",
            });
        }
        const report = farm_service_1.farmService.duplicateCheck({
            aadhaar_id,
            land_survey_number,
            geojson: req.body?.geojson,
            exclude_farm_id: req.body?.exclude_farm_id,
        });
        return res.json(report);
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.farmRouter.patch("/:farmId", auth_middleware_1.requireAuth, (0, auth_middleware_1.requireRoles)("admin", "agronomist"), async (req, res) => {
    try {
        const farmId = paramAsString(req.params.farmId);
        const farm = await farm_service_1.farmService.updateFarm(farmId, {
            id: req.user.id,
            role: req.user.role,
        }, req.body ?? {});
        return res.json({ farm });
    }
    catch (error) {
        return res.status(400).json({ message: error.message });
    }
});
exports.farmRouter.get("/:farmId/qr", async (req, res) => {
    try {
        const payload = await farm_service_1.farmService.getQrPayload(paramAsString(req.params.farmId));
        const data_url = await qrcode_1.default.toDataURL(JSON.stringify(payload), {
            errorCorrectionLevel: "M",
            margin: 1,
            width: 256,
        });
        return res.json({ data_url, payload });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
exports.farmRouter.get("/", (_req, res) => {
    return res.json({ farms: farm_service_1.farmService.list() });
});
exports.farmRouter.get("/:farmId", (req, res) => {
    try {
        const farm = farm_service_1.farmService.getById(paramAsString(req.params.farmId));
        return res.json({ farm });
    }
    catch (error) {
        return res.status(404).json({ message: error.message });
    }
});
