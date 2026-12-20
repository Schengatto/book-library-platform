import { Types, type Connection } from "mongoose";
import { leaveAllWaitlists } from "#src/modules/circulation/application/leave-all-waitlists";
import { recordAccountClosure } from "#src/modules/wallet/application/record-account-closure";
import { verifyPassword } from "#src/modules/auth/password-hasher";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";
import type { Logger } from "#src/shared/logging/logger";
import { createAccountsRepository, type AccountUser } from "./repository";

export interface AccountsService {
  deleteAccount: (userId: string, password: string) => Promise<void>;
}

function refusalFor(user: AccountUser | null): AppError {
  if (!user) {
    return new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }
  if (user.commitments > 0) {
    return new AppError("HAS_COMMITMENTS", 409, "Return the books and cancel the holds first", {
      commitments: user.commitments,
    });
  }
  if (user.balanceCents < 0) {
    return new AppError("NEGATIVE_BALANCE", 409, "Settle the negative balance first", {
      amountToTopUpCents: -user.balanceCents,
    });
  }
  return new AppError("FORBIDDEN", 403, "Not allowed");
}

export function createAccountsService(dependencies: {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}): AccountsService {
  const { connection, businessClock, logger } = dependencies;
  const repository = createAccountsRepository(connection);

  async function deleteAccount(userId: string, password: string): Promise<void> {
    const id = new Types.ObjectId(userId);
    const user = await repository.findActiveUser(id);
    if (!user) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    if (!user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
      throw new AppError("WRONG_PASSWORD", 403, "Wrong password");
    }
    const deleted = await connection.transaction(async (session) => {
      const now = businessClock.now();
      const memberBefore = await repository.anonymiseDeletableMember(id, now, session);
      if (!memberBefore) {
        return false;
      }
      await recordAccountClosure({ connection, logger }, session, id, memberBefore.balanceCents, now);
      await leaveAllWaitlists(connection, session, id, now);
      await repository.deleteSessionsOfUser(id, session);
      await repository.deleteResetsOfUser(id, session);
      return true;
    });
    if (!deleted) {
      throw refusalFor(await repository.findActiveUser(id));
    }
  }

  return { deleteAccount };
}
