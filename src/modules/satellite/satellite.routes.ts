import { Router } from "express";
import type { BhuvanLulcYear } from "../../integrations/bhuvan-lulc";
import { satelliteService } from "./satellite.service";

export const satelliteRouter = Router();

const parseYear = (raw: unknown): BhuvanLulcYear | undefined => {
  if (raw === "0506" || raw === "1112") return raw;
  return undefined;
};

satelliteRouter.get("/lulc", async (req, res) => {
  try {
    const year = parseYear(req.query.year);
    const distcode =
      typeof req.query.distcode === "string" ? req.query.distcode : undefined;
    const statcode =
      typeof req.query.statcode === "string" ? req.query.statcode : undefined;
    const farmId =
      typeof req.query.farm_id === "string" ? req.query.farm_id : undefined;

    const lulc = await satelliteService.getLulcStats(farmId, {
      year,
      distcode,
      statcode,
    });
    return res.json({ lulc });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

satelliteRouter.get("/lulc/pie", async (req, res) => {
  try {
    const year = parseYear(req.query.year);
    const distcode =
      typeof req.query.distcode === "string" ? req.query.distcode : undefined;
    const statcode =
      typeof req.query.statcode === "string" ? req.query.statcode : undefined;
    const farmId =
      typeof req.query.farm_id === "string" ? req.query.farm_id : undefined;

    const payload = await satelliteService.getLulcPie(farmId, {
      year,
      distcode,
      statcode,
    });
    return res.json(payload);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

satelliteRouter.get("/farms/:farmId/lulc", async (req, res) => {
  try {
    const farmId = Array.isArray(req.params.farmId)
      ? req.params.farmId[0]
      : req.params.farmId;
    const year = parseYear(req.query.year);
    const distcode =
      typeof req.query.distcode === "string" ? req.query.distcode : undefined;
    const statcode =
      typeof req.query.statcode === "string" ? req.query.statcode : undefined;

    const lulc = await satelliteService.getLulcStats(farmId, {
      year,
      distcode,
      statcode,
    });
    return res.json({ farm_id: farmId, lulc });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});
