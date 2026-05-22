import { isDatabaseEnabled } from "../../db/connection";
import { notificationRepository } from "../../db/repositories/notification.repository";
import { store } from "../../data/store";
import type { NotificationChannel, NotificationJob } from "../../types/domain";
import { sendEmail } from "../../integrations/providers/email.provider";
import { sendPush } from "../../integrations/providers/push.provider";
import { sendSms } from "../../integrations/providers/sms.provider";

const MAX_ATTEMPTS = 5;
const RETRY_MS = 30_000;

const persist = async (job: NotificationJob): Promise<void> => {
  if (isDatabaseEnabled()) {
    await notificationRepository.upsert(job);
  }
};

async function deliver(job: NotificationJob): Promise<void> {
  const subject = job.template;
  let result: { ok: boolean; messageId?: string; error?: string };

  if (job.channel === "sms") {
    result = await sendSms(job.to, job.body);
  } else if (job.channel === "email") {
    result = await sendEmail(job.to, subject, job.body);
  } else {
    result = await sendPush(job.to, subject, job.body);
  }

  if (result.ok) {
    job.status = "sent";
    job.sent_at = new Date().toISOString();
    job.provider_message_id = result.messageId;
    job.last_error = undefined;
  } else {
    job.attempts = (job.attempts ?? 0) + 1;
    job.last_error = result.error;
    if (job.attempts >= (job.max_attempts ?? MAX_ATTEMPTS)) {
      job.status = "failed";
    } else {
      job.status = "queued";
      job.next_retry_at = new Date(Date.now() + RETRY_MS).toISOString();
      store.notificationQueue.push(job.id);
    }
  }
  store.notificationJobs.set(job.id, job);
  await persist(job);
}

export const notificationsService = {
  send(params: {
    channel: NotificationChannel;
    to: string;
    template: string;
    body: string;
  }): NotificationJob {
    const now = new Date().toISOString();
    const id = store.nextId("notif");
    const job: NotificationJob = {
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
    store.notificationJobs.set(id, job);
    store.notificationQueue.push(id);
    void persist(job);
    return job;
  },

  async processOne(id: string): Promise<NotificationJob | null> {
    const job = store.notificationJobs.get(id);
    if (!job || job.status === "sent") return job ?? null;
    if (job.next_retry_at && new Date(job.next_retry_at).getTime() > Date.now()) {
      return job;
    }
    job.status = "processing";
    store.notificationJobs.set(id, job);
    await deliver(job);
    return job;
  },

  async processQueueBatch(limit = 10): Promise<number> {
    let processed = 0;
    const ids: string[] = [];
    while (ids.length < limit && store.notificationQueue.length > 0) {
      const id = store.notificationQueue.shift();
      if (id) ids.push(id);
    }
    if (isDatabaseEnabled() && ids.length === 0) {
      const pending = await notificationRepository.listPending(limit);
      for (const j of pending) {
        if (!store.notificationJobs.has(j.id)) {
          store.notificationJobs.set(j.id, j);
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

  listRecent(limit = 50): NotificationJob[] {
    const ids = [...store.notificationQueue].slice(-limit).reverse();
    const fromQueue = ids
      .map((id) => store.notificationJobs.get(id))
      .filter((j): j is NotificationJob => Boolean(j));
    const all = [...store.notificationJobs.values()]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
    const seen = new Set<string>();
    const merged: NotificationJob[] = [];
    for (const j of [...fromQueue, ...all]) {
      if (!seen.has(j.id)) {
        seen.add(j.id);
        merged.push(j);
      }
    }
    return merged.slice(0, limit);
  },
};
