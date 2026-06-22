import { getRedis } from '@/lib/queue';
import { isProduction } from '@/lib/env';

type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

/** Sliding-window rate limit using Redis. Fails closed in production when Redis is down. */
export async function rateLimit(
  key: string,
  limit: number,
  windowSec: number
): Promise<RateLimitResult> {
  try {
    const redis = getRedis();
    const bucket = `rl:${key}:${Math.floor(Date.now() / (windowSec * 1000))}`;
    const count = await redis.incr(bucket);
    if (count === 1) await redis.expire(bucket, windowSec);
    if (count > limit) return { ok: false, retryAfterSec: windowSec };
    return { ok: true };
  } catch {
    if (isProduction()) return { ok: false, retryAfterSec: 60 };
    return { ok: true };
  }
}

export async function rateLimitOrThrow(key: string, limit: number, windowSec: number) {
  const result = await rateLimit(key, limit, windowSec);
  if (!result.ok) {
    const err = new Error(`Rate limit exceeded. Try again in ${result.retryAfterSec}s.`);
    (err as Error & { status: number }).status = 429;
    throw err;
  }
}
