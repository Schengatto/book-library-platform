const MILLISECONDS_PER_DAY = 86_400_000;

export const SLIDING_WINDOW_MS = 7 * MILLISECONDS_PER_DAY;
export const ABSOLUTE_LIMIT_MS = 30 * MILLISECONDS_PER_DAY;
export const REFRESH_INTERVAL_MS = 60_000;

export function computeExpiresAt(createdAt: Date, lastSeenAt: Date): Date {
  const slidingExpiry = lastSeenAt.getTime() + SLIDING_WINDOW_MS;
  const absoluteExpiry = createdAt.getTime() + ABSOLUTE_LIMIT_MS;
  return new Date(Math.min(slidingExpiry, absoluteExpiry));
}

export function needsRefresh(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= REFRESH_INTERVAL_MS;
}
