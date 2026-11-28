import { rateLimited } from "./errors";
import { logger } from "./logger";
import { redis } from "./redis";

export type RateLimitRule = { limit: number; windowSec: number };

/**
 * Fixed-window rate limiter backed by Redis (INCR + EXPIRE, atomic via MULTI).
 * Fails open if Redis is unavailable so an infra blip never takes the API down.
 */
export async function enforceRateLimit(key: string, rule: RateLimitRule): Promise<void> {
  try {
    const r = redis();
    if (r.status === "wait") await r.connect();
    const bucket = Math.floor(Date.now() / 1000 / rule.windowSec);
    const redisKey = `rl:${key}:${bucket}`;
    const [[, count]] = (await r
      .multi()
      .incr(redisKey)
      .expire(redisKey, rule.windowSec + 1)
      .exec()) as [[null, number], [null, number]];
    if (count > rule.limit) {
      const retryAfter = rule.windowSec - (Math.floor(Date.now() / 1000) % rule.windowSec);
      throw rateLimited(retryAfter);
    }
  } catch (e) {
    if (e instanceof Error && e.name === "AppError") throw e;
    logger.warn({ err: e }, "rate limiter unavailable; failing open");
  }
}
