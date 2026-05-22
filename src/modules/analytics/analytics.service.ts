import { getLatest, store } from "../../data/store";
import type { CropType } from "../../types/domain";
import { farmService } from "../farms/farm.service";

export const analyticsService = {
  dashboard(): {
    totals: {
      farms: number;
      proofs: number;
      ingestion_jobs_queued: number;
      notifications_pending: number;
    };
    crops: Record<CropType | string, number>;
    health: { average: number; sample_size: number };
    ai: { farms_with_ai: number; anomaly_count: number };
    ingestion: { completed: number; failed: number; queued: number };
  } {
    const farms = farmService.list();
    const crops: Record<string, number> = {};
    let healthSum = 0;
    let healthN = 0;
    let aiFarms = 0;
    let anomalies = 0;

    for (const farm of farms) {
      crops[farm.crop_type] = (crops[farm.crop_type] ?? 0) + 1;
      const ai = getLatest(store.aiOutputs.get(farm.id));
      if (ai) {
        aiFarms += 1;
        healthSum += ai.health_score;
        healthN += 1;
        if (ai.anomaly_flag) anomalies += 1;
      }
    }

    let ingestCompleted = 0;
    let ingestFailed = 0;
    let ingestQueued = 0;
    for (const job of store.ingestionJobs.values()) {
      if (job.status === "completed") ingestCompleted += 1;
      else if (job.status === "failed") ingestFailed += 1;
      else if (job.status === "queued") ingestQueued += 1;
    }

    let notifPending = 0;
    for (const n of store.notificationJobs.values()) {
      if (n.status === "queued" || n.status === "processing") notifPending += 1;
    }

    return {
      totals: {
        farms: farms.length,
        proofs: store.unifiedProofsById.size,
        ingestion_jobs_queued: ingestQueued,
        notifications_pending: notifPending,
      },
      crops,
      health: {
        average: healthN ? healthSum / healthN : 0,
        sample_size: healthN,
      },
      ai: { farms_with_ai: aiFarms, anomaly_count: anomalies },
      ingestion: {
        completed: ingestCompleted,
        failed: ingestFailed,
        queued: ingestQueued,
      },
    };
  },

  farmAnalytics(farmId: string): {
    farm_id: string;
    crop_type: string;
    normalized_series: { timestamp: string; ndvi: number; rainfall: number; temperature: number }[];
    ai_latest: ReturnType<typeof getLatest<import("../../types/domain").AIOutput>>;
    proof_count: number;
  } {
    farmService.getById(farmId);
    const batches = store.normalizedBatches.get(farmId) ?? [];
    const series = batches.slice(-30).map((b) => ({
      timestamp: b.timestamp,
      ndvi: b.ndvi_index,
      rainfall: b.rainfall,
      temperature: b.temperature,
    }));
    const proof_count = [...store.unifiedProofsById.values()].filter(
      (p) => p.farm_id === farmId,
    ).length;
    return {
      farm_id: farmId,
      crop_type: farmService.getById(farmId).crop_type,
      normalized_series: series,
      ai_latest: getLatest(store.aiOutputs.get(farmId)),
      proof_count,
    };
  },

  cropTrends(): {
    trends: {
      crop_type: string;
      farm_count: number;
      avg_health: number;
      avg_ndvi: number;
      avg_yield_prediction: number;
    }[];
  } {
    const farms = farmService.list();
    const byCrop = new Map<
      string,
      { count: number; health: number[]; ndvi: number[]; yield: number[] }
    >();

    for (const farm of farms) {
      const bucket = byCrop.get(farm.crop_type) ?? {
        count: 0,
        health: [],
        ndvi: [],
        yield: [],
      };
      bucket.count += 1;
      const ai = getLatest(store.aiOutputs.get(farm.id));
      if (ai) {
        bucket.health.push(ai.health_score);
        bucket.yield.push(ai.predicted_yield);
      }
      const batch = getLatest(store.normalizedBatches.get(farm.id));
      if (batch) bucket.ndvi.push(batch.ndvi_index);
      byCrop.set(farm.crop_type, bucket);
    }

    const trends = [...byCrop.entries()].map(([crop_type, b]) => ({
      crop_type,
      farm_count: b.count,
      avg_health: b.health.length
        ? b.health.reduce((a, c) => a + c, 0) / b.health.length
        : 0,
      avg_ndvi: b.ndvi.length
        ? b.ndvi.reduce((a, c) => a + c, 0) / b.ndvi.length
        : 0,
      avg_yield_prediction: b.yield.length
        ? b.yield.reduce((a, c) => a + c, 0) / b.yield.length
        : 0,
    }));

    return { trends };
  },
};
