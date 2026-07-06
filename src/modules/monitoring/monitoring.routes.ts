import { Router } from "express";
import { monitoringService } from "./monitoring.service";
import { ingestionService } from "../ingestion/ingestion.service";

export const monitoringRouter = Router();

monitoringRouter.post("/:farmId/ingest/iot", (req, res) => {
  const { farmId } = req.params;
  const { soil_moisture, temperature, timestamp } = req.body;

  if (typeof soil_moisture !== "number" || typeof temperature !== "number") {
    return res.status(400).json({
      message: "Required fields: soil_moisture, temperature",
    });
  }

  try {
    const record = monitoringService.ingestSource(farmId, {
      source: "iot",
      timestamp,
      payload: { soil_moisture, temperature },
    });

    return res.status(201).json({
      message: "IoT payload ingested into topic farm.sensor.data and stored in data lake.",
      raw_record: record,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

monitoringRouter.post("/:farmId/ingest/satellite", async (req, res) => {
  const { farmId } = req.params;
  const { ndvi_index, crop_index, timestamp, fetch_bhuvan, year, distcode, statcode } =
    req.body;

  if (fetch_bhuvan === true) {
    try {
      const { job } = await ingestionService.enqueueAndProcess({
        farm_id: farmId,
        source: "satellite",
        payload: {
          fetch_bhuvan: true,
          year: year === "0506" || year === "1112" ? year : "1112",
          distcode: typeof distcode === "string" ? distcode : undefined,
          statcode: typeof statcode === "string" ? statcode : undefined,
        },
      });
      return res.status(202).json({
        message:
          "Satellite ingestion queued (NASA POWER + Bhuvan LULC when district/state code and token are configured).",
        job,
      });
    } catch (error) {
      return res.status(400).json({ message: (error as Error).message });
    }
  }

  if (typeof ndvi_index !== "number") {
    return res.status(400).json({
      message: "Required field: ndvi_index (or set fetch_bhuvan: true)",
    });
  }

  try {
    const record = monitoringService.ingestSource(farmId, {
      source: "satellite",
      timestamp,
      payload: {
        ndvi_index,
        crop_index: typeof crop_index === "number" ? crop_index : 0,
      },
    });

    return res.status(201).json({
      message:
        "Satellite payload ingested from cron workflow into topic farm.satellite.data.",
      raw_record: record,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

monitoringRouter.post("/:farmId/ingest/weather", (req, res) => {
  const { farmId } = req.params;
  const { rainfall, temperature, timestamp } = req.body;

  if (typeof rainfall !== "number") {
    return res.status(400).json({
      message: "Required field: rainfall",
    });
  }

  try {
    const payload: Record<string, number> = { rainfall };
    if (typeof temperature === "number") {
      payload.temperature = temperature;
    }

    const record = monitoringService.ingestSource(farmId, {
      source: "weather",
      timestamp,
      payload,
    });

    return res.status(201).json({
      message: "Weather payload ingested into topic farm.weather.data.",
      raw_record: record,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

monitoringRouter.post("/:farmId/normalize", (req, res) => {
  const { farmId } = req.params;
  try {
    const normalized = monitoringService.normalizeLatestBatch(farmId);
    return res.status(201).json({
      message:
        "Data normalized into unified schema and written to InfluxDB-compatible timeseries.",
      normalized_batch: normalized,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

monitoringRouter.post("/:farmId/ai/run", (req, res) => {
  const { farmId } = req.params;
  try {
    const ai_output = monitoringService.runAiInference(farmId);
    return res.status(201).json({
      message: "AI processing completed for latest normalized batch.",
      ai_output,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

monitoringRouter.get("/:farmId/data/latest", (req, res) => {
  const { farmId } = req.params;
  try {
    const normalized_batch = monitoringService.getLatestBatch(farmId);
    if (!normalized_batch) {
      return res.status(404).json({ message: "No normalized data found." });
    }
    return res.json({ normalized_batch });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

monitoringRouter.get("/:farmId/ai/latest", (req, res) => {
  const { farmId } = req.params;
  try {
    const ai_output = monitoringService.getLatestAiOutput(farmId);
    if (!ai_output) {
      return res.status(404).json({ message: "No AI output found." });
    }
    return res.json({ ai_output });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});
