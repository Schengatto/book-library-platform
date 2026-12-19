const MILLISECONDS_PER_DAY = 86_400_000;

// Inactivity after which a session expires.
export const SLIDING_WINDOW_MS = 7 * MILLISECONDS_PER_DAY;
// Hard limit from login, even for a session in constant use.
export const ABSOLUTE_LIMIT_MS = 30 * MILLISECONDS_PER_DAY;
// Minimum gap between two lastSeenAt writes, so not every request writes the session.
export const REFRESH_INTERVAL_MS = 60_000;

export function computeExpiresAt(createdAt: Date, lastSeenAt: Date): Date {
  const slidingExpiry = lastSeenAt.getTime() + SLIDING_WINDOW_MS;
  const absoluteExpiry = createdAt.getTime() + ABSOLUTE_LIMIT_MS;
  return new Date(Math.min(slidingExpiry, absoluteExpiry));
}

export function needsRefresh(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= REFRESH_INTERVAL_MS;
}
