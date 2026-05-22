import { getLatest, store } from "../../data/store";
import type {
  AIOutput,
  NormalizedFarmData,
  RawIngestionRecord,
  SourceType,
} from "../../types/domain";
import { sha256 } from "../../utils/crypto";
import { farmService } from "../farms/farm.service";

type IngestSourceInput = {
  source: SourceType;
  payload: Record<string, number | string | boolean>;
  timestamp?: string;
};

const pushItem = <T>(map: Map<string, T[]>, key: string, value: T): void => {
  const list = map.get(key) ?? [];
  list.push(value);
  map.set(key, list);
};

const topicBySource: Record<SourceType, string> = {
  iot: "farm.sensor.data",
  satellite: "farm.satellite.data",
  weather: "farm.weather.data",
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const getLatestSourceRecord = (
  farmId: string,
  source: SourceType,
): RawIngestionRecord | undefined => {
  const records = store.rawIngestion.get(farmId) ?? [];
  return [...records].reverse().find((item) => item.source === source);
};

const getRequiredNumber = (
  payload: Record<string, number | string | boolean>,
  key: string,
): number => {
  const value = payload[key];
  if (typeof value !== "number") {
    throw new Error(`${key} is required and must be a number`);
  }
  return value;
};

const estimateBaseYieldPerAcre = (cropType: string): number => {
  switch (cropType) {
    case "wheat":
      return 3.6;
    case "rice":
      return 4.1;
    case "cotton":
      return 2.0;
    case "maize":
      return 4.5;
    case "sugarcane":
      return 26;
    default:
      return 3.2;
  }
};

const growthStageFromNdvi = (
  ndvi: number,
): AIOutput["growth_stage"] => {
  if (ndvi < 0.3) {
    return "germination";
  }
  if (ndvi < 0.55) {
    return "vegetative";
  }
  if (ndvi < 0.72) {
    return "flowering";
  }
  return "maturity";
};

export const monitoringService = {
  ingestSource(farmId: string, input: IngestSourceInput): RawIngestionRecord {
    farmService.getById(farmId);
    const timestamp = input.timestamp ?? new Date().toISOString();
    const ingestionId = store.nextId("ingestion");
    const dataLakeUri = `s3://agritrust-data-lake/raw/${farmId}/${input.source}/${ingestionId}.json`;

    const record: RawIngestionRecord = {
      id: ingestionId,
      farm_id: farmId,
      source: input.source,
      topic: topicBySource[input.source],
      payload: input.payload,
      timestamp,
      data_lake_uri: dataLakeUri,
    };

    pushItem(store.rawIngestion, farmId, record);
    return record;
  },

  normalizeLatestBatch(farmId: string): NormalizedFarmData {
    farmService.getById(farmId);
    const latestIot = getLatestSourceRecord(farmId, "iot");
    const latestSatellite = getLatestSourceRecord(farmId, "satellite");
    const latestWeather = getLatestSourceRecord(farmId, "weather");

    if (!latestIot || !latestSatellite || !latestWeather) {
      throw new Error(
        "Missing required source data. Ingest iot, satellite, and weather records first.",
      );
    }

    const iotSoil = getRequiredNumber(latestIot.payload, "soil_moisture");
    const iotTemp = getRequiredNumber(latestIot.payload, "temperature");
    const satelliteNdvi = getRequiredNumber(latestSatellite.payload, "ndvi_index");
    const weatherRain = getRequiredNumber(latestWeather.payload, "rainfall");
    const weatherTemp =
      typeof latestWeather.payload.temperature === "number"
        ? latestWeather.payload.temperature
        : iotTemp;

    const normalized: NormalizedFarmData = {
      id: store.nextId("batch"),
      farm_id: farmId,
      timestamp: new Date().toISOString(),
      soil_moisture: Number(iotSoil.toFixed(2)),
      temperature: Number(((iotTemp + weatherTemp) / 2).toFixed(2)),
      ndvi_index: Number(satelliteNdvi.toFixed(3)),
      rainfall: Number(weatherRain.toFixed(2)),
    };

    pushItem(store.normalizedBatches, farmId, normalized);
    return normalized;
  },

  runAiInference(farmId: string): AIOutput {
    const farm = farmService.getById(farmId);
    const latestBatch = getLatest(store.normalizedBatches.get(farmId));
    const latestIot = getLatestSourceRecord(farmId, "iot");
    const latestSatellite = getLatestSourceRecord(farmId, "satellite");
    const latestWeather = getLatestSourceRecord(farmId, "weather");

    if (!latestBatch) {
      throw new Error(
        `No normalized batch found for ${farmId}. Normalize data before AI inference.`,
      );
    }

    const moistureScore = clamp((latestBatch.soil_moisture / 55) * 25, 0, 25);
    const ndviScore = clamp((latestBatch.ndvi_index / 0.8) * 45, 0, 45);
    const rainfallScore = clamp((1 - Math.abs(latestBatch.rainfall - 35) / 45) * 20, 0, 20);
    const tempScore = clamp((1 - Math.abs(latestBatch.temperature - 28) / 18) * 10, 0, 10);
    const healthScore = Math.round(clamp(moistureScore + ndviScore + rainfallScore + tempScore, 0, 100));

    const baseYield = estimateBaseYieldPerAcre(farm.crop_type) * farm.land_area_acres;
    const predictedYield = Number((baseYield * (healthScore / 100)).toFixed(2));
    const anomalyFlag = healthScore < 45 || latestBatch.ndvi_index < 0.35;

    const sourceIdPayload = `${latestIot?.id ?? "none"}|${latestSatellite?.id ?? "none"}|${latestWeather?.id ?? "none"}`;
    const freshnessPenalty =
      latestIot && latestSatellite && latestWeather ? 0 : 0.15;
    const confidenceScore = Number(
      clamp(0.9 - freshnessPenalty - (anomalyFlag ? 0.05 : 0), 0.55, 0.98).toFixed(2),
    );

    const aiOutput: AIOutput = {
      id: store.nextId("ai"),
      farm_id: farmId,
      crop_type: farm.crop_type,
      growth_stage: growthStageFromNdvi(latestBatch.ndvi_index),
      health_score: healthScore,
      predicted_yield: predictedYield,
      anomaly_flag: anomalyFlag,
      confidence_score: confidenceScore,
      timestamp: new Date().toISOString(),
      data_sources_hash: sha256(sourceIdPayload),
    };

    pushItem(store.aiOutputs, farmId, aiOutput);
    return aiOutput;
  },

  getLatestBatch(farmId: string): NormalizedFarmData | undefined {
    farmService.getById(farmId);
    return getLatest(store.normalizedBatches.get(farmId));
  },

  getLatestAiOutput(farmId: string): AIOutput | undefined {
    farmService.getById(farmId);
    return getLatest(store.aiOutputs.get(farmId));
  },

  getLatestSourceData(
    farmId: string,
    source: SourceType,
  ): RawIngestionRecord | undefined {
    farmService.getById(farmId);
    return getLatestSourceRecord(farmId, source);
  },
};
