import type { ClientSession, Connection, Types } from "mongoose";
import { PASSWORD_RESET_MODEL, type PasswordResetRecord } from "#src/modules/auth/password-reset-model";
import { SESSION_MODEL, type SessionRecord } from "#src/modules/auth/session-model";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";

export type AccountUser = UserRecord & { _id: Types.ObjectId };

export interface AccountsRepository {
  findActiveUser(userId: Types.ObjectId): Promise<AccountUser | null>;
  anonymiseDeletableMember(userId: Types.ObjectId, deletedAt: Date, session: ClientSession): Promise<AccountUser | null>;
  deleteSessionsOfUser(userId: Types.ObjectId, session: ClientSession): Promise<void>;
  deleteResetsOfUser(userId: Types.ObjectId, session: ClientSession): Promise<void>;
}

export function createAccountsRepository(connection: Connection): AccountsRepository {
  const users = () => connection.model<UserRecord>(USER_MODEL);
  const sessions = () => connection.model<SessionRecord>(SESSION_MODEL);
  const resets = () => connection.model<PasswordResetRecord>(PASSWORD_RESET_MODEL);
  return {
    findActiveUser: (userId) => users().findOne({ _id: userId, deletedAt: null }).lean<AccountUser>().exec(),
    anonymiseDeletableMember: (userId, deletedAt, session) =>
      users()
        .findOneAndUpdate(
          { _id: userId, role: "MEMBER", commitments: 0, balanceCents: { $gte: 0 }, deletedAt: null },
          { $set: { email: null, passwordHash: null, deletedAt, balanceCents: 0 } },
          { returnDocument: "before", session },
        )
        .lean<AccountUser>()
        .exec(),
    deleteSessionsOfUser: async (userId, session) => {
      await sessions().deleteMany({ userId }, { session });
    },
    deleteResetsOfUser: async (userId, session) => {
      await resets().deleteMany({ userId }, { session });
    },
  };
}
