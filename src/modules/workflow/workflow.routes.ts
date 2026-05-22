import { Router } from "express";
import { workflowService } from "./workflow.service";

export const workflowRouter = Router();

workflowRouter.post("/:farmId/run-cycle", async (req, res) => {
  const { farmId } = req.params;
  const { iot, satellite, weather, product, claim_threshold } = req.body;

  if (
    !iot ||
    typeof iot.soil_moisture !== "number" ||
    typeof iot.temperature !== "number" ||
    !satellite ||
    typeof satellite.ndvi_index !== "number" ||
    !weather ||
    typeof weather.rainfall !== "number"
  ) {
    return res.status(400).json({
      message:
        "Required body: iot{soil_moisture,temperature}, satellite{ndvi_index}, weather{rainfall}",
    });
  }

  try {
    const result = await workflowService.runCycle(farmId, {
      iot,
      satellite,
      weather,
      product,
      claim_threshold,
    });
    return res.status(201).json({
      message: "End-to-end farm cycle completed.",
      result,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});
