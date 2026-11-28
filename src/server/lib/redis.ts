import IORedis, { type Redis } from "ioredis";
import { env } from "./env";

declare global {
  var __greetingsRedis: Redis | undefined;
}

/**
 * Shared Redis connection for rate limiting and lightweight coordination.
 * BullMQ creates its own connections (it needs `maxRetriesPerRequest: null`).
 */
export function redis(): Redis {
  if (!globalThis.__greetingsRedis) {
    globalThis.__greetingsRedis = new IORedis(env().REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    globalThis.__greetingsRedis.on("error", () => {
      /* logged by callers; avoid unhandled 'error' crash */
    });
  }
  return globalThis.__greetingsRedis;
}

/** Connection options BullMQ expects. */
export function bullConnection() {
  const url = new URL(env().REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    db: url.pathname && url.pathname !== "/" ? Number(url.pathname.slice(1)) : undefined,
    tls: url.protocol === "rediss:" ? {} : undefined,
    maxRetriesPerRequest: null as null,
  };
}
