import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { farmService } from "../modules/farms/farm.service";
import { monitoringService } from "../modules/monitoring/monitoring.service";
import { ingestionService } from "../modules/ingestion/ingestion.service";
import { proofService } from "../modules/proof/proof.service";

/**
 * OpenAPI-aligned path aliases (spec paths without /api prefix segment duplication).
 */
export const aliasesRouter = Router();

aliasesRouter.post("/farm/create", async (req, res) => {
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
    !gps
  ) {
    return res.status(400).json({ message: "Missing required farm fields" });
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
    return res.status(201).json(registration);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

aliasesRouter.get("/farm/:id", (req, res) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const farm = farmService.getById(id);
    return res.json({ farm });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

aliasesRouter.put("/farm/update", requireAuth, async (req, res) => {
  try {
    const farmId = String(req.body?.farm_id ?? req.body?.id ?? "");
    if (!farmId) {
      return res.status(400).json({ message: "farm_id required" });
    }
    const { farm_id: _omit, id: _id2, ...patch } = req.body as Record<
      string,
      unknown
    >;
    const farm = await farmService.updateFarm(
      farmId,
      { id: req.user!.id, role: req.user!.role },
      patch as Parameters<typeof farmService.updateFarm>[2],
    );
    return res.json({ farm });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

const resolveFarmId = (req: {
  body: Record<string, unknown>;
  query: Record<string, unknown>;
}): string => {
  const id = req.body?.farm_id ?? req.query?.farm_id;
  if (!id) throw new Error("farm_id required in body or query");
  return String(id);
};

aliasesRouter.post("/sensor/data", (req, res) => {
  try {
    const farmId = resolveFarmId(req);
    const { soil_moisture, temperature, timestamp } = req.body as Record<
      string,
      unknown
    >;
    if (typeof soil_moisture !== "number" || typeof temperature !== "number") {
      return res.status(400).json({
        message: "Required: farm_id, soil_moisture, temperature",
      });
    }
    const record = monitoringService.ingestSource(farmId, {
      source: "iot",
      timestamp: typeof timestamp === "string" ? timestamp : undefined,
      payload: { soil_moisture, temperature },
    });
    return res.status(201).json({ raw_record: record });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

aliasesRouter.post("/satellite/data", async (req, res) => {
  try {
    const farmId = resolveFarmId(req);
    const body = req.body as Record<string, unknown>;
    if (typeof body.ndvi_index === "number") {
      const record = monitoringService.ingestSource(farmId, {
        source: "satellite",
        payload: {
          ndvi_index: body.ndvi_index,
          crop_index: typeof body.crop_index === "number" ? body.crop_index : 0,
        },
        timestamp:
          typeof body.timestamp === "string" ? body.timestamp : undefined,
      });
      return res.status(201).json({ raw_record: record });
    }
    const { job } = await ingestionService.enqueueAndMaybeQueue({
      farm_id: farmId,
      source: "satellite",
      payload: body,
    });
    return res.status(202).json({ job, message: "Satellite ingestion queued" });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

aliasesRouter.post("/weather/data", async (req, res) => {
  try {
    const farmId = resolveFarmId(req);
    const body = req.body as Record<string, unknown>;
    if (typeof body.rainfall === "number") {
      const payload: Record<string, number> = { rainfall: body.rainfall };
      if (typeof body.temperature === "number") {
        payload.temperature = body.temperature;
      }
      const record = monitoringService.ingestSource(farmId, {
        source: "weather",
        payload,
        timestamp:
          typeof body.timestamp === "string" ? body.timestamp : undefined,
      });
      return res.status(201).json({ raw_record: record });
    }
    const { job } = await ingestionService.enqueueAndMaybeQueue({
      farm_id: farmId,
      source: "weather",
      payload: body,
    });
    return res.status(202).json({ job, message: "Weather ingestion queued" });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

aliasesRouter.post("/proof/create", requireAuth, (req, res) => {
  try {
    const farm_id = String(req.body?.farm_id ?? "");
    if (!farm_id) {
      return res.status(400).json({ message: "farm_id required" });
    }
    const proof = proofService.create(farm_id);
    return res.status(201).json({ proof });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

aliasesRouter.get("/proof/:id", async (req, res) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const proof = await proofService.getByIdAsync(id);
    return res.json({ proof });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});
