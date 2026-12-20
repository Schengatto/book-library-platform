import type { Connection } from "mongoose";
import { writeOutboxEvent } from "#src/modules/notifications/outbox-writer";
import type { RealClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";
import type { Logger } from "#src/shared/logging/logger";
import { hashPassword } from "./password-hasher";
import { createPasswordResetRepository, type ResetUser } from "./password-reset-repository";
import { RESET_LINK_LIFETIME_MS } from "./reset-link-lifetime";
import { buildResetUrl } from "./reset-url";
import { generateSessionToken, hashSessionToken } from "./session-token";

function invalidResetLink(): AppError {
  return new AppError("RESET_LINK_INVALID", 409, "Reset link is invalid or expired");
}

function describeFailure(error: unknown): { errorName: string; errorCode: unknown } {
  if (!(error instanceof Error)) {
    return { errorName: "unknown", errorCode: undefined };
  }
  return { errorName: error.name, errorCode: (error as { code?: unknown }).code };
}

export interface PasswordResetService {
  requestPasswordReset: (email: string) => Promise<void>;
  confirmPasswordReset: (token: string, password: string) => Promise<void>;
}

export function createPasswordResetService(dependencies: {
  connection: Connection;
  realClock: RealClock;
  appBaseUrl: string;
  logger: Logger;
}): PasswordResetService {
  const { connection, realClock, appBaseUrl, logger } = dependencies;
  const repository = createPasswordResetRepository(connection);

  async function issueResetLink(user: ResetUser & { email: string }): Promise<void> {
    const token = generateSessionToken();
    const now = realClock.now();
    await connection.transaction(async (session) => {
      await repository.deleteResetsOfUser(user._id, session);
      const resetId = await repository.insertReset(
        {
          tokenHash: hashSessionToken(token),
          userId: user._id,
          expiresAt: new Date(now.getTime() + RESET_LINK_LIFETIME_MS),
        },
        session,
      );
      await writeOutboxEvent(connection, session, {
        eventKey: `password-reset:${resetId.toString()}`,
        event: "PasswordResetRequested",
        userId: user._id,
        to: user.email,
        template: "password-reset",
        data: { resetUrl: buildResetUrl(appBaseUrl, token) },
        createdAt: now,
      });
    });
  }

  async function requestPasswordReset(email: string): Promise<void> {
    const user = await repository.findUserByEmail(email.trim().toLowerCase());
    if (!user?.email) {
      return;
    }
    try {
      await issueResetLink({ ...user, email: user.email });
    } catch (error) {
      logger.error({ userId: user._id.toString(), ...describeFailure(error) }, "password reset request failed");
    }
  }

  async function confirmPasswordReset(token: string, password: string): Promise<void> {
    const tokenHash = hashSessionToken(token);
    if (!(await repository.hasUsableReset(tokenHash, realClock.now()))) {
      throw invalidResetLink();
    }
    const passwordHash = await hashPassword(password);
    await connection.transaction(async (session) => {
      const userId = await repository.consumeReset(tokenHash, realClock.now(), session);
      if (!userId || !(await repository.updatePasswordHash(userId, passwordHash, session))) {
        throw invalidResetLink();
      }
      await repository.deleteSessionsOfUser(userId, session);
    });
  }

  return { requestPasswordReset, confirmPasswordReset };
}
