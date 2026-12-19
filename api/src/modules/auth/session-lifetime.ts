const MILLISECONDS_PER_DAY = 86_400_000;

export const INACTIVITY_TIMEOUT_MS = 7 * MILLISECONDS_PER_DAY;
export const MAX_SESSION_AGE_MS = 30 * MILLISECONDS_PER_DAY;
export const LAST_SEEN_UPDATE_INTERVAL_MS = 60_000;

export function computeExpiresAt(createdAt: Date, lastSeenAt: Date): Date {
  const slidingExpiry = lastSeenAt.getTime() + INACTIVITY_TIMEOUT_MS;
  const absoluteExpiry = createdAt.getTime() + MAX_SESSION_AGE_MS;
  return new Date(Math.min(slidingExpiry, absoluteExpiry));
}

export function needsRefresh(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= LAST_SEEN_UPDATE_INTERVAL_MS;
}
