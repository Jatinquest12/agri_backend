import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { ingestionService } from "./ingestion.service";
import type { IngestionSource } from "../../types/domain";

export const ingestionRouter = Router();
const paramAsString = (v: string | string[]): string =>
  Array.isArray(v) ? v[0] : v;

ingestionRouter.post("/jobs", requireAuth, async (req, res) => {
  try {
    const farm_id = String(req.body?.farm_id ?? "");
    const source = String(req.body?.source ?? "") as IngestionSource;
    const payload =
      (req.body?.payload as Record<string, unknown> | undefined) ?? {};
    if (!farm_id || !["satellite", "weather", "manual_image"].includes(source)) {
      return res.status(400).json({
        message: "farm_id and source (satellite|weather|manual_image) required",
      });
    }
    const sync = Boolean(req.body?.process_immediately ?? true);
    if (sync) {
      const { job } = await ingestionService.enqueueAndProcess({
        farm_id,
        source,
        payload,
      });
      return res.status(201).json({ job });
    }
    const job = ingestionService.enqueue({ farm_id, source, payload });
    return res.status(202).json({ job });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

ingestionRouter.get("/jobs/:jobId", requireAuth, (req, res) => {
  try {
    const job = ingestionService.getJob(paramAsString(req.params.jobId));
    return res.json({ job });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

ingestionRouter.post("/jobs/:jobId/process", requireAuth, async (req, res) => {
  try {
    const job = await ingestionService.processJob(paramAsString(req.params.jobId));
    return res.json({ job });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});
