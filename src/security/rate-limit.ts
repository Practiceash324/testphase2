import type { D1DatabaseLike } from '../db/types';
import { RateLimitError } from '../db/errors';

export interface RateLimitRule {
  readonly scope: string;
  readonly identifier: string;
  readonly maxRequests: number;
  readonly windowSeconds: number;
}

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly resetEpochSeconds: number;
}

/**
 * Stateless D1-backed fixed-window rate limiter safe across distributed Workers isolates.
 * All queries are parameterized.
 */
export async function checkRateLimit(
  db: D1DatabaseLike,
  rule: RateLimitRule,
  nowEpochSeconds = Math.floor(Date.now() / 1000),
): Promise<RateLimitResult> {
  const windowStart = Math.floor(nowEpochSeconds / rule.windowSeconds) * rule.windowSeconds;
  const expiresAt = windowStart + rule.windowSeconds;
  const bucketKey = `${rule.scope}:${rule.identifier}:${windowStart}`;

  await db
    .prepare(
      `INSERT INTO rate_limits (bucket_key, window_start, request_count, expires_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET request_count = request_count + 1`,
    )
    .bind(bucketKey, windowStart, expiresAt)
    .run();

  const row = await db
    .prepare(`SELECT request_count FROM rate_limits WHERE bucket_key = ?`)
    .bind(bucketKey)
    .first<{ request_count: number }>();

  const count = row?.request_count ?? 1;
  const allowed = count <= rule.maxRequests;

  return {
    allowed,
    remaining: Math.max(0, rule.maxRequests - count),
    resetEpochSeconds: expiresAt,
  };
}

export async function enforceRateLimit(
  db: D1DatabaseLike,
  rule: RateLimitRule,
  nowEpochSeconds = Math.floor(Date.now() / 1000),
): Promise<void> {
  const result = await checkRateLimit(db, rule, nowEpochSeconds);
  if (!result.allowed) {
    const retryAfter = Math.max(1, result.resetEpochSeconds - nowEpochSeconds);
    throw new RateLimitError(retryAfter);
  }
}

export async function pruneExpiredRateLimits(
  db: D1DatabaseLike,
  nowEpochSeconds = Math.floor(Date.now() / 1000),
): Promise<void> {
  await db
    .prepare(`DELETE FROM rate_limits WHERE expires_at < ?`)
    .bind(nowEpochSeconds)
    .run();
}
