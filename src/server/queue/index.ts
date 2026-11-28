import { Queue, type JobsOptions } from "bullmq";
import { bullConnection } from "@/server/lib/redis";

/* ------------------------------------------------------------------ */
/* Queue names and job payloads (shared by API and worker)             */
/* ------------------------------------------------------------------ */

export const QUEUES = {
  greetings: "greetings",
  media: "media",
  system: "system",
} as const;

export const JOBS = {
  deliverGreeting: "deliver-greeting",
  processVideo: "process-video",
  tickDue: "tick-due",
  tickReminders: "tick-reminders",
  cleanupAssets: "cleanup-assets",
} as const;

export type DeliverGreetingJob = { greetingId: string };
export type ProcessVideoJob = { assetId: string };

/* ------------------------------------------------------------------ */
/* Producers (lazy singletons, safe to import from Next.js routes)     */
/* ------------------------------------------------------------------ */

declare global {
  var __greetingsQueues: Record<string, Queue> | undefined;
}

function getQueue(name: string): Queue {
  const cache = (globalThis.__greetingsQueues ??= {});
  if (!cache[name]) {
    cache[name] = new Queue(name, {
      connection: bullConnection(),
      defaultJobOptions: {
        removeOnComplete: { age: 24 * 3600, count: 5000 },
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    });
  }
  return cache[name];
}

export const greetingsQueue = () => getQueue(QUEUES.greetings);
export const mediaQueue = () => getQueue(QUEUES.media);
export const systemQueue = () => getQueue(QUEUES.system);

const retry = (attempts: number, delayMs: number): JobsOptions => ({
  attempts,
  backoff: { type: "exponential", delay: delayMs },
});

// BullMQ custom job ids must not contain ":" (it is the Redis key separator).
export const deliverJobId = (greetingId: string) => `deliver-${greetingId}`;

/** Idempotent by jobId: enqueueing the same greeting twice is a no-op while the first job exists. */
export async function enqueueDeliverGreeting(greetingId: string, opts: JobsOptions = {}) {
  return greetingsQueue().add(
    JOBS.deliverGreeting,
    { greetingId } satisfies DeliverGreetingJob,
    { jobId: deliverJobId(greetingId), ...retry(5, 30_000), ...opts },
  );
}

export async function enqueueProcessVideo(assetId: string) {
  return mediaQueue().add(
    JOBS.processVideo,
    { assetId } satisfies ProcessVideoJob,
    { jobId: `process-${assetId}`, ...retry(3, 20_000) },
  );
}

/** Registers the repeatable system jobs (called by the worker on boot; safe to call repeatedly). */
export async function registerSchedulers() {
  const q = systemQueue();
  await q.upsertJobScheduler(JOBS.tickDue, { every: 60_000 }, { name: JOBS.tickDue });
  await q.upsertJobScheduler(JOBS.tickReminders, { every: 15 * 60_000 }, { name: JOBS.tickReminders });
  await q.upsertJobScheduler(
    JOBS.cleanupAssets,
    { pattern: "0 4 * * *", tz: "UTC" },
    { name: JOBS.cleanupAssets },
  );
}

export async function closeQueues() {
  const cache = globalThis.__greetingsQueues ?? {};
  await Promise.all(Object.values(cache).map((q) => q.close()));
  globalThis.__greetingsQueues = {};
}
