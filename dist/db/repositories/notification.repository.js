"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationRepository = void 0;
const connection_1 = require("../connection");
function rowToJob(r) {
    return {
        id: String(r.id),
        channel: r.channel,
        to: String(r.recipient),
        template: String(r.template),
        body: String(r.body),
        status: r.status,
        provider_message_id: r.provider_message_id
            ? String(r.provider_message_id)
            : undefined,
        attempts: Number(r.attempts ?? 0),
        max_attempts: Number(r.max_attempts ?? 5),
        next_retry_at: r.next_retry_at
            ? r.next_retry_at instanceof Date
                ? r.next_retry_at.toISOString()
                : String(r.next_retry_at)
            : undefined,
        last_error: r.last_error ? String(r.last_error) : undefined,
        created_at: r.created_at instanceof Date
            ? r.created_at.toISOString()
            : String(r.created_at),
        sent_at: r.sent_at
            ? r.sent_at instanceof Date
                ? r.sent_at.toISOString()
                : String(r.sent_at)
            : undefined,
    };
}
exports.notificationRepository = {
    async upsert(job) {
        const pool = (0, connection_1.getPool)();
        await pool.query(`INSERT INTO notification_jobs (
        id, channel, recipient, template, body, status, provider_message_id,
        attempts, max_attempts, next_retry_at, last_error, created_at, sent_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        provider_message_id = EXCLUDED.provider_message_id,
        attempts = EXCLUDED.attempts,
        next_retry_at = EXCLUDED.next_retry_at,
        last_error = EXCLUDED.last_error,
        sent_at = EXCLUDED.sent_at`, [
            job.id,
            job.channel,
            job.to,
            job.template,
            job.body,
            job.status,
            job.provider_message_id ?? null,
            job.attempts ?? 0,
            job.max_attempts ?? 5,
            job.next_retry_at ?? null,
            job.last_error ?? null,
            job.created_at,
            job.sent_at ?? null,
        ]);
    },
    async listPending(limit = 30) {
        const pool = (0, connection_1.getPool)();
        const { rows } = await pool.query(`SELECT * FROM notification_jobs
       WHERE status IN ('queued','processing')
          OR (status = 'failed' AND attempts < max_attempts
              AND (next_retry_at IS NULL OR next_retry_at <= now()))
       ORDER BY created_at ASC
       LIMIT $1`, [limit]);
        return rows.map(rowToJob);
    },
    async hydrateToStore(storeJobs, queue) {
        const pending = await this.listPending(200);
        for (const job of pending) {
            storeJobs.set(job.id, job);
            if (job.status === "queued" || job.status === "processing") {
                queue.push(job.id);
            }
        }
    },
};
