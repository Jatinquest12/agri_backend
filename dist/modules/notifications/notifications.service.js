"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationsService = void 0;
const connection_1 = require("../../db/connection");
const notification_repository_1 = require("../../db/repositories/notification.repository");
const store_1 = require("../../data/store");
const email_provider_1 = require("../../integrations/providers/email.provider");
const push_provider_1 = require("../../integrations/providers/push.provider");
const sms_provider_1 = require("../../integrations/providers/sms.provider");
const MAX_ATTEMPTS = 5;
const RETRY_MS = 30000;
const persist = async (job) => {
    if ((0, connection_1.isDatabaseEnabled)()) {
        await notification_repository_1.notificationRepository.upsert(job);
    }
};
async function deliver(job) {
    const subject = job.template;
    let result;
    if (job.channel === "sms") {
        result = await (0, sms_provider_1.sendSms)(job.to, job.body);
    }
    else if (job.channel === "email") {
        result = await (0, email_provider_1.sendEmail)(job.to, subject, job.body);
    }
    else {
        result = await (0, push_provider_1.sendPush)(job.to, subject, job.body);
    }
    if (result.ok) {
        job.status = "sent";
        job.sent_at = new Date().toISOString();
        job.provider_message_id = result.messageId;
        job.last_error = undefined;
    }
    else {
        job.attempts = (job.attempts ?? 0) + 1;
        job.last_error = result.error;
        if (job.attempts >= (job.max_attempts ?? MAX_ATTEMPTS)) {
            job.status = "failed";
        }
        else {
            job.status = "queued";
            job.next_retry_at = new Date(Date.now() + RETRY_MS).toISOString();
            store_1.store.notificationQueue.push(job.id);
        }
    }
    store_1.store.notificationJobs.set(job.id, job);
    await persist(job);
}
exports.notificationsService = {
    send(params) {
        const now = new Date().toISOString();
        const id = store_1.store.nextId("notif");
        const job = {
            id,
            channel: params.channel,
            to: params.to,
            template: params.template,
            body: params.body,
            status: "queued",
            created_at: now,
            attempts: 0,
            max_attempts: MAX_ATTEMPTS,
        };
        store_1.store.notificationJobs.set(id, job);
        store_1.store.notificationQueue.push(id);
        void persist(job);
        return job;
    },
    async processOne(id) {
        const job = store_1.store.notificationJobs.get(id);
        if (!job || job.status === "sent")
            return job ?? null;
        if (job.next_retry_at && new Date(job.next_retry_at).getTime() > Date.now()) {
            return job;
        }
        job.status = "processing";
        store_1.store.notificationJobs.set(id, job);
        await deliver(job);
        return job;
    },
    async processQueueBatch(limit = 10) {
        let processed = 0;
        const ids = [];
        while (ids.length < limit && store_1.store.notificationQueue.length > 0) {
            const id = store_1.store.notificationQueue.shift();
            if (id)
                ids.push(id);
        }
        if ((0, connection_1.isDatabaseEnabled)() && ids.length === 0) {
            const pending = await notification_repository_1.notificationRepository.listPending(limit);
            for (const j of pending) {
                if (!store_1.store.notificationJobs.has(j.id)) {
                    store_1.store.notificationJobs.set(j.id, j);
                }
                ids.push(j.id);
            }
        }
        for (const id of ids) {
            await this.processOne(id);
            processed += 1;
        }
        return processed;
    },
    listRecent(limit = 50) {
        const ids = [...store_1.store.notificationQueue].slice(-limit).reverse();
        const fromQueue = ids
            .map((id) => store_1.store.notificationJobs.get(id))
            .filter((j) => Boolean(j));
        const all = [...store_1.store.notificationJobs.values()]
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, limit);
        const seen = new Set();
        const merged = [];
        for (const j of [...fromQueue, ...all]) {
            if (!seen.has(j.id)) {
                seen.add(j.id);
                merged.push(j);
            }
        }
        return merged.slice(0, limit);
    },
};
