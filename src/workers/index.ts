import { isDatabaseEnabled } from "../db/connection";
import { ingestionJobRepository } from "../db/repositories/ingestion-job.repository";
import { notificationRepository } from "../db/repositories/notification.repository";
import { store } from "../data/store";
import { ingestionService } from "../modules/ingestion/ingestion.service";
import { notificationsService } from "../modules/notifications/notifications.service";

const INGESTION_INTERVAL_MS = Number(process.env.INGESTION_WORKER_MS ?? 5000);
const NOTIFICATION_INTERVAL_MS = Number(
  process.env.NOTIFICATION_WORKER_MS ?? 3000,
);

let ingestionTimer: ReturnType<typeof setInterval> | undefined;
let notificationTimer: ReturnType<typeof setInterval> | undefined;

async function runIngestionWorker(): Promise<void> {
  const batch: string[] = [];
  while (batch.length < 5 && store.ingestionQueue.length > 0) {
    const id = store.ingestionQueue.shift();
    if (id) batch.push(id);
  }
  if (isDatabaseEnabled() && batch.length === 0) {
    const jobs = await ingestionJobRepository.listQueued(5);
    for (const j of jobs) {
      if (!store.ingestionJobs.has(j.id)) {
        store.ingestionJobs.set(j.id, j);
      }
      batch.push(j.id);
    }
  }
  for (const id of batch) {
    try {
      await ingestionService.processJob(id);
    } catch {
      /* logged on job */
    }
  }
}

async function runNotificationWorker(): Promise<void> {
  await notificationsService.processQueueBatch(10);
}

export async function startBackgroundWorkers(): Promise<void> {
  if (isDatabaseEnabled()) {
    await ingestionJobRepository.hydrateToStore(
      store.ingestionJobs,
      store.ingestionQueue,
    );
    await notificationRepository.hydrateToStore(
      store.notificationJobs,
      store.notificationQueue,
    );
  }

  ingestionTimer = setInterval(() => {
    void runIngestionWorker();
  }, INGESTION_INTERVAL_MS);

  notificationTimer = setInterval(() => {
    void runNotificationWorker();
  }, NOTIFICATION_INTERVAL_MS);

  // eslint-disable-next-line no-console
  console.log(
    `[workers] ingestion every ${INGESTION_INTERVAL_MS}ms, notifications every ${NOTIFICATION_INTERVAL_MS}ms`,
  );
}

export function stopBackgroundWorkers(): void {
  if (ingestionTimer) clearInterval(ingestionTimer);
  if (notificationTimer) clearInterval(notificationTimer);
}
