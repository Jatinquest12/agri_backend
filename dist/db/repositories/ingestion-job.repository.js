"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestionJobRepository = void 0;
const connection_1 = require("../connection");
function rowToJob(r) {
    return {
        id: String(r.id),
        farm_id: String(r.farm_id),
        source: r.source,
        status: r.status,
        payload_ref: String(r.payload_ref),
        payload_hash: String(r.payload_hash),
        normalized_batch_id: r.normalized_batch_id
            ? String(r.normalized_batch_id)
            : undefined,
        error_message: r.error_message ? String(r.error_message) : undefined,
        created_at: r.created_at instanceof Date
            ? r.created_at.toISOString()
            : String(r.created_at),
        updated_at: r.updated_at instanceof Date
            ? r.updated_at.toISOString()
            : String(r.updated_at),
    };
}
exports.ingestionJobRepository = {
    async upsert(job, payload) {
        const pool = (0, connection_1.getPool)();
        await pool.query(`INSERT INTO ingestion_jobs (
        id, farm_id, source, status, payload_ref, payload_hash, payload,
        normalized_batch_id, error_message, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        normalized_batch_id = EXCLUDED.normalized_batch_id,
        error_message = EXCLUDED.error_message,
        updated_at = EXCLUDED.updated_at`, [
            job.id,
            job.farm_id,
            job.source,
            job.status,
            job.payload_ref,
            job.payload_hash,
            payload ? JSON.stringify(payload) : null,
            job.normalized_batch_id ?? null,
            job.error_message ?? null,
            job.created_at,
            job.updated_at,
        ]);
    },
    async listQueued(limit = 20) {
        const pool = (0, connection_1.getPool)();
        const { rows } = await pool.query(`SELECT * FROM ingestion_jobs
       WHERE status = 'queued'
       ORDER BY created_at ASC
       LIMIT $1`, [limit]);
        return rows.map(rowToJob);
    },
    async hydrateToStore(storeJobs, queue) {
        const pool = (0, connection_1.getPool)();
        const { rows } = await pool.query(`SELECT * FROM ingestion_jobs WHERE status IN ('queued','processing') ORDER BY created_at`);
        for (const row of rows) {
            const job = rowToJob(row);
            storeJobs.set(job.id, job);
            if (job.status === "queued")
                queue.push(job.id);
        }
    },
};
