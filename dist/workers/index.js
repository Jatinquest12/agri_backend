"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startBackgroundWorkers = startBackgroundWorkers;
exports.stopBackgroundWorkers = stopBackgroundWorkers;
const connection_1 = require("../db/connection");
const ingestion_job_repository_1 = require("../db/repositories/ingestion-job.repository");
const notification_repository_1 = require("../db/repositories/notification.repository");
const store_1 = require("../data/store");
const ingestion_service_1 = require("../modules/ingestion/ingestion.service");
const notifications_service_1 = require("../modules/notifications/notifications.service");
const INGESTION_INTERVAL_MS = Number(process.env.INGESTION_WORKER_MS ?? 5000);
const NOTIFICATION_INTERVAL_MS = Number(process.env.NOTIFICATION_WORKER_MS ?? 3000);
let ingestionTimer;
let notificationTimer;
async function runIngestionWorker() {
    const batch = [];
    while (batch.length < 5 && store_1.store.ingestionQueue.length > 0) {
        const id = store_1.store.ingestionQueue.shift();
        if (id)
            batch.push(id);
    }
    if ((0, connection_1.isDatabaseEnabled)() && batch.length === 0) {
        const jobs = await ingestion_job_repository_1.ingestionJobRepository.listQueued(5);
        for (const j of jobs) {
            if (!store_1.store.ingestionJobs.has(j.id)) {
                store_1.store.ingestionJobs.set(j.id, j);
            }
            batch.push(j.id);
        }
    }
    for (const id of batch) {
        try {
            await ingestion_service_1.ingestionService.processJob(id);
        }
        catch {
            /* logged on job */
        }
    }
}
async function runNotificationWorker() {
    await notifications_service_1.notificationsService.processQueueBatch(10);
}
async function startBackgroundWorkers() {
    if ((0, connection_1.isDatabaseEnabled)()) {
        await ingestion_job_repository_1.ingestionJobRepository.hydrateToStore(store_1.store.ingestionJobs, store_1.store.ingestionQueue);
        await notification_repository_1.notificationRepository.hydrateToStore(store_1.store.notificationJobs, store_1.store.notificationQueue);
    }
    ingestionTimer = setInterval(() => {
        void runIngestionWorker();
    }, INGESTION_INTERVAL_MS);
    notificationTimer = setInterval(() => {
        void runNotificationWorker();
    }, NOTIFICATION_INTERVAL_MS);
    // eslint-disable-next-line no-console
    console.log(`[workers] ingestion every ${INGESTION_INTERVAL_MS}ms, notifications every ${NOTIFICATION_INTERVAL_MS}ms`);
}
function stopBackgroundWorkers() {
    if (ingestionTimer)
        clearInterval(ingestionTimer);
    if (notificationTimer)
        clearInterval(notificationTimer);
}
