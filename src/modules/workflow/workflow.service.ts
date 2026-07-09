import { creditService } from "../credit/credit.service";
import { farmService } from "../farms/farm.service";
import { insuranceService } from "../insurance/insurance.service";
import { monitoringService } from "../monitoring/monitoring.service";
import { poaService } from "../poa/poa.service";
import { traceabilityService } from "../traceability/traceability.service";

type WorkflowInput = {
  iot: {
    soil_moisture: number;
    temperature: number;
  };
  satellite: {
    ndvi_index: number;
    crop_index?: number;
  };
  weather: {
    rainfall: number;
    temperature?: number;
  };
  product?: {
    product_name: string;
    batch_number: string;
  };
  claim_threshold?: number;
};

export const workflowService = {
  async runCycle(farmId: string, input: WorkflowInput) {
    const farm = farmService.getById(farmId);
    const iot = monitoringService.ingestSource(farmId, {
      source: "iot",
      payload: input.iot,
    });
    const satellite = monitoringService.ingestSource(farmId, {
      source: "satellite",
      payload: input.satellite,
    });
    const weather = monitoringService.ingestSource(farmId, {
      source: "weather",
      payload: input.weather,
    });
    const normalized_batch = monitoringService.normalizeLatestBatch(farmId);
    const ai_output = monitoringService.runAiInference(farmId);
    const proof = await poaService.generate(farmId);
    const claim = await insuranceService.evaluate(farmId, input.claim_threshold ?? 45);
    const credit_profile = await creditService.generateForFarmer(farm.aadhaar_id);
    const traceability = traceabilityService.tagProduct(farmId, {
      product_name: input.product?.product_name ?? "Produce Batch",
      batch_number: input.product?.batch_number ?? `BATCH-${Date.now()}`,
    });

    return {
      farm,
      ingestion: { iot, satellite, weather },
      normalized_batch,
      ai_output,
      proof,
      claim,
      credit_profile,
      traceability,
    };
  },
};
