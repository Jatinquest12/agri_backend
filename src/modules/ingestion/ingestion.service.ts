import { isDatabaseEnabled } from "../../db/connection";
import { ingestionJobRepository } from "../../db/repositories/ingestion-job.repository";
import { store } from "../../data/store";
import type { IngestionJob, IngestionSource } from "../../types/domain";
import { sha256 } from "../../utils/crypto";
import { fetchSatelliteNormalizedRows } from "./integrations/satellite.adapter";
import { fetchWeatherNormalizedRows } from "./integrations/weather.adapter";
import { putObject } from "../../integrations/object-storage";

const normalizePayload = (payload: Record<string, unknown>): string =>
  JSON.stringify(payload, Object.keys(payload).sort());

const getIngestionJob = (id: string): IngestionJob => {
  const job = store.ingestionJobs.get(id);
  if (!job) {
    throw new Error(`Ingestion job ${id} not found`);
  }
  return job;
};

const persistJob = async (
  job: IngestionJob,
  payload?: Record<string, unknown>,
): Promise<void> => {
  if (isDatabaseEnabled()) {
    await ingestionJobRepository.upsert(job, payload);
  }
};

export const ingestionService = {
  enqueue(params: {
    farm_id: string;
    source: IngestionSource;
    payload: Record<string, unknown>;
    process_immediately?: boolean;
  }): IngestionJob {
    const now = new Date().toISOString();
    const id = store.nextId("ingestJob");
    const payload_hash = sha256(normalizePayload(params.payload));
    const job: IngestionJob = {
      id,
      farm_id: params.farm_id,
      source: params.source,
      status: "queued",
      payload_ref: `inline://${id}`,
      payload_hash,
      created_at: now,
      updated_at: now,
    };
    store.ingestionJobs.set(id, job);
    store.ingestionPayloads.set(id, params.payload);
    store.ingestionQueue.push(id);
    void persistJob(job, params.payload);

    if (params.process_immediately !== false) {
      void this.processJob(id);
    }
    return job;
  },

  enqueueAndMaybeQueue(params: {
    farm_id: string;
    source: IngestionSource;
    payload: Record<string, unknown>;
  }): Promise<{ job: IngestionJob }> {
    const job = this.enqueue({
      ...params,
      process_immediately: false,
    });
    return Promise.resolve({ job });
  },

  getJob(id: string): IngestionJob {
    return getIngestionJob(id);
  },

  async processJob(id: string): Promise<IngestionJob> {
    const job = getIngestionJob(id);
    const now = new Date().toISOString();
    job.status = "processing";
    job.updated_at = now;
    store.ingestionJobs.set(id, job);
    await persistJob(job);

    try {
      let rows: import("../../types/domain").NormalizedFarmData[] = [];
      if (job.source === "satellite") {
        const payload = store.ingestionPayloads.get(id) ?? {};
        rows = await fetchSatelliteNormalizedRows(job.farm_id, {
          year:
            payload.year === "0506" || payload.year === "1112"
              ? payload.year
              : undefined,
          distcode:
            typeof payload.distcode === "string" ? payload.distcode : undefined,
          statcode:
            typeof payload.statcode === "string" ? payload.statcode : undefined,
        });
      } else if (job.source === "weather") {
        rows = await fetchWeatherNormalizedRows(job.farm_id);
      } else {
        rows = [
          {
            id: store.nextId("batch"),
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
      const stored = await putObject(
        `ingestion/${job.farm_id}/${id}.json`,
        payloadBuf,
        "application/json",
      );
      job.payload_ref = stored.uri;

      const existing = store.normalizedBatches.get(job.farm_id) ?? [];
      store.normalizedBatches.set(job.farm_id, [...existing, ...rows]);
      job.status = "completed";
      job.normalized_batch_id = rows[0]?.id;
      job.error_message = undefined;
    } catch (e) {
      job.status = "failed";
      job.error_message = (e as Error).message;
      store.ingestionQueue.push(id);
    }
    job.updated_at = new Date().toISOString();
    store.ingestionJobs.set(id, job);
    await persistJob(job);
    return job;
  },

  async enqueueAndProcess(params: {
    farm_id: string;
    source: IngestionSource;
    payload: Record<string, unknown>;
  }): Promise<{ job: IngestionJob }> {
    const job = this.enqueue({ ...params, process_immediately: true });
    await this.processJob(job.id);
    return { job: getIngestionJob(job.id) };
  },
};
