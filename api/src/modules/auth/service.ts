import type { Connection } from "mongoose";
import type { RealClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";
import type { CurrentUser } from "#src/shared/http/current-user";
import { verifyPassword } from "./password-hasher";
import { createAuthRepository, type StoredUser } from "./repository";
import { computeExpiresAt, needsRefresh } from "./session-lifetime";
import { generateSessionToken, hashSessionToken } from "./session-token";

// Verified when the email is unknown, so the login answer takes the same time either way.
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export interface AuthService {
  login: (email: string, password: string) => Promise<{ token: string; user: CurrentUser }>;
  logout: (token: string) => Promise<void>;
  resolveSession: (token: string) => Promise<CurrentUser | null>;
}

function toCurrentUser(user: StoredUser): CurrentUser {
  return {
    id: user._id.toString(),
    email: user.email ?? "",
    role: user.role,
    balanceCents: user.balanceCents,
    commitments: user.commitments,
  };
}

export function createAuthService(dependencies: { connection: Connection; realClock: RealClock }): AuthService {
  const repository = createAuthRepository(dependencies.connection);
  const { realClock } = dependencies;

  async function login(email: string, password: string) {
    const user = await repository.findUserByEmail(email.trim().toLowerCase());
    const passwordHash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
    const passwordMatches = await verifyPassword(password, passwordHash);
    if (!user?.passwordHash || !passwordMatches) {
      throw new AppError("INVALID_CREDENTIALS", 401, "Invalid email or password");
    }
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

  async function logout(token: string): Promise<void> {
    await repository.deleteSessionByTokenHash(hashSessionToken(token));
  }

  async function resolveSession(token: string): Promise<CurrentUser | null> {
    const session = await repository.findSessionByTokenHash(hashSessionToken(token));
    const now = realClock.now();
    if (!session || session.expiresAt.getTime() <= now.getTime()) {
      return null;
    }
    const user = await repository.findUserById(session.userId);
    if (!user) {
      return null;
    }
    if (needsRefresh(session.lastSeenAt, now)) {
      await repository.refreshSession(session._id, now, computeExpiresAt(session.createdAt, now));
    }
    return toCurrentUser(user);
  }

  return { login, logout, resolveSession };
}
