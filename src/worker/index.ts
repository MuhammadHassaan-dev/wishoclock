/**
 * Background worker: run alongside the web app.
 *
 *   npm run worker          (dev, auto-restarts)
 *   npm run worker:start    (prod)
 *
 * Responsibilities:
 *  - every minute: claim greetings whose local-midnight send time has arrived → deliver
 *  - process uploaded videos (ffmpeg → mp4 + thumbnail)
 *  - every 15 minutes: send 7/3/1-day reminders to senders
 *  - nightly: clean up abandoned uploads
 */
import "dotenv/config";
import { Worker, type Job } from "bullmq";
import { closeDb } from "@/server/db";
import { logger } from "@/server/lib/logger";
import { bullConnection } from "@/server/lib/redis";
import { closeQueues, JOBS, QUEUES, registerSchedulers, type DeliverGreetingJob, type ProcessVideoJob } from "@/server/queue";
import { deliverGreeting, tickDue, tickReminders } from "@/server/services/dispatch";
import { cleanupAssets, processVideo } from "@/server/services/uploads";

const log = logger.child({ component: "worker" });
const connection = bullConnection();

const greetingsWorker = new Worker<DeliverGreetingJob>(
  QUEUES.greetings,
  async (job: Job<DeliverGreetingJob>) => {
    await deliverGreeting(job.data.greetingId, {
      attempt: job.attemptsMade + 1,
      maxAttempts: job.opts.attempts ?? 1,
    });
  },
  { connection, concurrency: Number(process.env.WORKER_GREETINGS_CONCURRENCY ?? 10) },
);

const mediaWorker = new Worker<ProcessVideoJob>(
  QUEUES.media,
  async (job) => processVideo(job.data.assetId),
  // ffmpeg is CPU-bound; keep this low and scale by adding worker processes.
  { connection, concurrency: Number(process.env.WORKER_MEDIA_CONCURRENCY ?? 2), lockDuration: 10 * 60_000 },
);

const systemWorker = new Worker(
  QUEUES.system,
  async (job) => {
    switch (job.name) {
      case JOBS.tickDue:
        return tickDue();
      case JOBS.tickReminders:
        return tickReminders();
      case JOBS.cleanupAssets:
        return { removed: await cleanupAssets() };
      default:
        log.warn({ name: job.name }, "unknown system job");
    }
  },
  { connection, concurrency: 1 },
);

for (const w of [greetingsWorker, mediaWorker, systemWorker]) {
  w.on("failed", (job, err) =>
    log.error({ queue: w.name, jobId: job?.id, attempt: job?.attemptsMade, err: err.message }, "job failed"),
  );
  w.on("error", (err) => log.error({ queue: w.name, err }, "worker error"));
  w.on("ready", () => log.info({ queue: w.name }, "worker ready"));
}

async function main() {
  await registerSchedulers();
  log.info("schedulers registered: tick-due (1m), tick-reminders (15m), cleanup-assets (daily)");
}

async function shutdown(signal: string) {
  log.info({ signal }, "shutting down");
  const timer = setTimeout(() => process.exit(1), 30_000).unref();
  await Promise.allSettled([greetingsWorker.close(), mediaWorker.close(), systemWorker.close()]);
  await Promise.allSettled([closeQueues(), closeDb()]);
  clearTimeout(timer);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (err) => log.error({ err }, "unhandledRejection"));

main().catch((err) => {
  log.fatal({ err }, "worker failed to start");
  process.exit(1);
});
