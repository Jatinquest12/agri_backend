import { Router } from "express";
import QRCode from "qrcode";
import { farmService } from "./farm.service";
import { requireAuth, requireRoles } from "../../middleware/auth.middleware";

export const farmRouter = Router();
const paramAsString = (v: string | string[]): string =>
  Array.isArray(v) ? v[0] : v;
const allowedCropTypes = new Set([
  "wheat",
  "rice",
  "cotton",
  "maize",
  "sugarcane",
]);

farmRouter.post("/register", async (req, res) => {
  const {
    farmer_name,
    aadhaar_id,
    land_survey_number,
    crop_type,
    land_area_acres,
    gps,
  } = req.body;

  if (
    !farmer_name ||
    !aadhaar_id ||
    !land_survey_number ||
    !crop_type ||
    typeof land_area_acres !== "number" ||
    !gps ||
    typeof gps.latitude !== "number" ||
    typeof gps.longitude !== "number"
  ) {
    return res.status(400).json({
      message:
        "Required fields: farmer_name, aadhaar_id, land_survey_number, crop_type, land_area_acres, gps.latitude, gps.longitude",
    });
  }

  if (!allowedCropTypes.has(crop_type)) {
    return res.status(400).json({
      message: "crop_type must be one of: wheat, rice, cotton, maize, sugarcane",
    });
  }

  try {
    const registration = await farmService.register({
      farmer_name,
      aadhaar_id,
      land_survey_number,
      crop_type,
      land_area_acres,
      gps,
    });

    return res.status(201).json({
      message:
        "Farm verified with government registry, metadata persisted, and blockchain anchor created.",
      ...registration,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

farmRouter.post(
  "/geojson/validate",
  requireAuth,
  requireRoles("admin", "agronomist", "farmer"),
  (req, res) => {
    try {
      const result = farmService.validateGeoJsonPolygon(req.body?.geojson);
      if (!result.ok) {
        return res.status(400).json({ valid: false, error: result.error });
      }
      return res.json({ valid: true, feature: result.feature });
    } catch (error) {
      return res.status(400).json({ message: (error as Error).message });
    }
  },
);

farmRouter.post(
  "/duplicate-check",
  requireAuth,
  requireRoles("admin", "agronomist", "farmer"),
  (req, res) => {
    try {
      const aadhaar_id = String(req.body?.aadhaar_id ?? "");
      const land_survey_number = String(req.body?.land_survey_number ?? "");
      if (!aadhaar_id || !land_survey_number) {
        return res.status(400).json({
          message: "aadhaar_id and land_survey_number required",
        });
      }
      const report = farmService.duplicateCheck({
        aadhaar_id,
        land_survey_number,
        geojson: req.body?.geojson,
        exclude_farm_id: req.body?.exclude_farm_id,
      });
      return res.json(report);
    } catch (error) {
      return res.status(400).json({ message: (error as Error).message });
    }
  },
);

farmRouter.patch(
  "/:farmId",
  requireAuth,
  requireRoles("admin", "agronomist"),
  async (req, res) => {
    try {
      const farmId = paramAsString(req.params.farmId);
      const farm = await farmService.updateFarm(
        farmId,
        {
          id: req.user!.id,
          role: req.user!.role,
        },
        req.body ?? {},
      );
      return res.json({ farm });
    } catch (error) {
      return res.status(400).json({ message: (error as Error).message });
    }
  },
);

farmRouter.get("/:farmId/qr", async (req, res) => {
  try {
    const payload = await farmService.getQrPayload(paramAsString(req.params.farmId));
    const data_url = await QRCode.toDataURL(JSON.stringify(payload), {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 256,
    });
    return res.json({ data_url, payload });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

farmRouter.get("/", (_req, res) => {
  return res.json({ farms: farmService.list() });
});

farmRouter.get("/:farmId", (req, res) => {
  try {
    const farm = farmService.getById(paramAsString(req.params.farmId));
    return res.json({ farm });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});
