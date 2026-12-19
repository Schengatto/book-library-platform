import type { RealClock } from "#src/shared/clock/business-clock";
import type { CurrentUser } from "#src/shared/http/current-user";
import type { AuthRepository, StoredUser } from "./repository";
import { computeExpiresAt } from "./session-lifetime";
import { generateSessionToken, hashSessionToken } from "./session-token";
import { toCurrentUser } from "./to-current-user";

export async function startSession(
  repository: AuthRepository,
  realClock: RealClock,
  user: StoredUser,
): Promise<{ token: string; user: CurrentUser }> {
  const token = generateSessionToken();
  const now = realClock.now();
  await repository.insertSession({
    tokenHash: hashSessionToken(token),
    userId: user._id,
    expiresAt: computeExpiresAt(now, now),
    lastSeenAt: now,
    createdAt: now,
  });
  return { token, user: toCurrentUser(user) };
}
