"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsService = void 0;
const store_1 = require("../../data/store");
const farm_service_1 = require("../farms/farm.service");
exports.analyticsService = {
    dashboard() {
        const farms = farm_service_1.farmService.list();
        const crops = {};
        let healthSum = 0;
        let healthN = 0;
        let aiFarms = 0;
        let anomalies = 0;
        for (const farm of farms) {
            crops[farm.crop_type] = (crops[farm.crop_type] ?? 0) + 1;
            const ai = (0, store_1.getLatest)(store_1.store.aiOutputs.get(farm.id));
            if (ai) {
                aiFarms += 1;
                healthSum += ai.health_score;
                healthN += 1;
                if (ai.anomaly_flag)
                    anomalies += 1;
            }
        }
        let ingestCompleted = 0;
        let ingestFailed = 0;
        let ingestQueued = 0;
        for (const job of store_1.store.ingestionJobs.values()) {
            if (job.status === "completed")
                ingestCompleted += 1;
            else if (job.status === "failed")
                ingestFailed += 1;
            else if (job.status === "queued")
                ingestQueued += 1;
        }
        let notifPending = 0;
        for (const n of store_1.store.notificationJobs.values()) {
            if (n.status === "queued" || n.status === "processing")
                notifPending += 1;
        }
        return {
            totals: {
                farms: farms.length,
                proofs: store_1.store.unifiedProofsById.size,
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
    farmAnalytics(farmId) {
        farm_service_1.farmService.getById(farmId);
        const batches = store_1.store.normalizedBatches.get(farmId) ?? [];
        const series = batches.slice(-30).map((b) => ({
            timestamp: b.timestamp,
            ndvi: b.ndvi_index,
            rainfall: b.rainfall,
            temperature: b.temperature,
        }));
        const proof_count = [...store_1.store.unifiedProofsById.values()].filter((p) => p.farm_id === farmId).length;
        return {
            farm_id: farmId,
            crop_type: farm_service_1.farmService.getById(farmId).crop_type,
            normalized_series: series,
            ai_latest: (0, store_1.getLatest)(store_1.store.aiOutputs.get(farmId)),
            proof_count,
        };
    },
    cropTrends() {
        const farms = farm_service_1.farmService.list();
        const byCrop = new Map();
        for (const farm of farms) {
            const bucket = byCrop.get(farm.crop_type) ?? {
                count: 0,
                health: [],
                ndvi: [],
                yield: [],
            };
            bucket.count += 1;
            const ai = (0, store_1.getLatest)(store_1.store.aiOutputs.get(farm.id));
            if (ai) {
                bucket.health.push(ai.health_score);
                bucket.yield.push(ai.predicted_yield);
            }
            const batch = (0, store_1.getLatest)(store_1.store.normalizedBatches.get(farm.id));
            if (batch)
                bucket.ndvi.push(batch.ndvi_index);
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
