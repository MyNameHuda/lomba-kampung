// Distributed PostgreSQL-backed rate limiter with in-memory fallback.
// Protects login & public registration across Vercel serverless instances.
import { type H3Event, createError, getHeader, setResponseHeader } from "h3";
import { get, run } from "./db/client";

type Bucket = { count: number; resetAt: number };
const memoryBuckets = new Map<string, Bucket>();

export function getClientIp(event: H3Event): string {
  const xff = getHeader(event, "x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = getHeader(event, "x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return (event.node.req.socket?.remoteAddress || "unknown").slice(0, 64);
}

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

// Check if a bucket is currently over the limit (without incrementing).
export async function assertRateLimitNotExceeded(
  event: H3Event,
  key: string,
  limit: number,
  message = "Terlalu banyak percobaan. Coba lagi nanti."
): Promise<void> {
  const now = nowSec();
  let bucket: Bucket | null = null;
  try {
    const row = await get<{ count: number; reset_at: number }>(
      "SELECT count, reset_at FROM rate_limits WHERE key = $1",
      key
    );
    if (row) bucket = { count: Number(row.count), resetAt: Number(row.reset_at) };
  } catch {
    bucket = memoryBuckets.get(key) ?? null;
  }

  if (bucket && bucket.resetAt > now && bucket.count >= limit) {
    const retryAfter = Math.max(1, bucket.resetAt - now);
    setResponseHeader(event, "Retry-After", retryAfter);
    throw createError({
      statusCode: 429,
      statusMessage: `${message} (${Math.ceil(retryAfter / 60)} menit lagi)`,
    });
  }
}

// Atomically increment a rate limit bucket and return updated count.
export async function hitRateLimit(
  key: string,
  windowSec: number
): Promise<Bucket> {
  const now = nowSec();
  const nextReset = now + windowSec;
  try {
    const row = await get<{ count: number; reset_at: number }>(
      `INSERT INTO rate_limits (key, count, reset_at)
       VALUES ($1, 1, $2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN rate_limits.reset_at <= $3 THEN 1 ELSE rate_limits.count + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at <= $3 THEN $2 ELSE rate_limits.reset_at END
       RETURNING count, reset_at`,
      key,
      nextReset,
      now
    );
    if (row) {
      return { count: Number(row.count), resetAt: Number(row.reset_at) };
    }
  } catch {
    // Fallback to in-memory limiter if table isn't migrated yet
  }

  const existing = memoryBuckets.get(key);
  const next: Bucket =
    !existing || existing.resetAt <= now
      ? { count: 1, resetAt: nextReset }
      : { count: existing.count + 1, resetAt: existing.resetAt };
  memoryBuckets.set(key, next);
  return next;
}

// Check + consume 1 token atomically; throws 429 if limit exceeded.
export async function enforceRateLimit(
  event: H3Event,
  key: string,
  limit: number,
  windowSec: number,
  message = "Terlalu banyak permintaan. Coba lagi nanti."
): Promise<void> {
  const now = nowSec();
  const bucket = await hitRateLimit(key, windowSec);
  if (bucket.count > limit) {
    const retryAfter = Math.max(1, bucket.resetAt - now);
    setResponseHeader(event, "Retry-After", retryAfter);
    throw createError({
      statusCode: 429,
      statusMessage: `${message} (${Math.ceil(retryAfter / 60)} menit lagi)`,
    });
  }
}

export async function clearRateLimit(key: string): Promise<void> {
  memoryBuckets.delete(key);
  try {
    await run("DELETE FROM rate_limits WHERE key = $1", key);
  } catch {
    // Ignore if table not present yet
  }
}
