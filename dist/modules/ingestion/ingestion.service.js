"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestionService = void 0;
const connection_1 = require("../../db/connection");
const ingestion_job_repository_1 = require("../../db/repositories/ingestion-job.repository");
const store_1 = require("../../data/store");
const crypto_1 = require("../../utils/crypto");
const satellite_adapter_1 = require("./integrations/satellite.adapter");
const weather_adapter_1 = require("./integrations/weather.adapter");
const object_storage_1 = require("../../integrations/object-storage");
const normalizePayload = (payload) => JSON.stringify(payload, Object.keys(payload).sort());
const getIngestionJob = (id) => {
    const job = store_1.store.ingestionJobs.get(id);
    if (!job) {
        throw new Error(`Ingestion job ${id} not found`);
    }
    return job;
};
const persistJob = async (job, payload) => {
    if ((0, connection_1.isDatabaseEnabled)()) {
        await ingestion_job_repository_1.ingestionJobRepository.upsert(job, payload);
    }
};
exports.ingestionService = {
    enqueue(params) {
        const now = new Date().toISOString();
        const id = store_1.store.nextId("ingestJob");
        const payload_hash = (0, crypto_1.sha256)(normalizePayload(params.payload));
        const job = {
            id,
            farm_id: params.farm_id,
            source: params.source,
            status: "queued",
            payload_ref: `inline://${id}`,
            payload_hash,
            created_at: now,
            updated_at: now,
        };
        store_1.store.ingestionJobs.set(id, job);
        store_1.store.ingestionQueue.push(id);
        void persistJob(job, params.payload);
        if (params.process_immediately !== false) {
            void this.processJob(id);
        }
        return job;
    },
    enqueueAndMaybeQueue(params) {
        const job = this.enqueue({
            ...params,
            process_immediately: false,
        });
        return Promise.resolve({ job });
    },
    getJob(id) {
        return getIngestionJob(id);
    },
    async processJob(id) {
        const job = getIngestionJob(id);
        const now = new Date().toISOString();
        job.status = "processing";
        job.updated_at = now;
        store_1.store.ingestionJobs.set(id, job);
        await persistJob(job);
        try {
            let rows = [];
            if (job.source === "satellite") {
                rows = await (0, satellite_adapter_1.fetchSatelliteNormalizedRows)(job.farm_id);
            }
            else if (job.source === "weather") {
                rows = await (0, weather_adapter_1.fetchWeatherNormalizedRows)(job.farm_id);
            }
            else {
                rows = [
                    {
                        id: store_1.store.nextId("batch"),
                        farm_id: job.farm_id,
                        timestamp: now,
                        soil_moisture: 0.3,
                        temperature: 26,
                        ndvi_index: 0.55,
                        rainfall: 0,
                    },
                ];
            }
            const payloadBuf = Buffer.from(JSON.stringify(rows));
            const stored = await (0, object_storage_1.putObject)(`ingestion/${job.farm_id}/${id}.json`, payloadBuf, "application/json");
            job.payload_ref = stored.uri;
            const existing = store_1.store.normalizedBatches.get(job.farm_id) ?? [];
            store_1.store.normalizedBatches.set(job.farm_id, [...existing, ...rows]);
            job.status = "completed";
            job.normalized_batch_id = rows[0]?.id;
            job.error_message = undefined;
        }
        catch (e) {
            job.status = "failed";
            job.error_message = e.message;
            store_1.store.ingestionQueue.push(id);
        }
        job.updated_at = new Date().toISOString();
        store_1.store.ingestionJobs.set(id, job);
        await persistJob(job);
        return job;
    },
    async enqueueAndProcess(params) {
        const job = this.enqueue({ ...params, process_immediately: true });
        await this.processJob(job.id);
        return { job: getIngestionJob(job.id) };
    },
};
