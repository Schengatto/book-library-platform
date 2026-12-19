import type { ClientSession, Connection, Types } from "mongoose";
import { PASSWORD_RESET_MODEL, type PasswordResetRecord } from "./password-reset-model";
import { SESSION_MODEL, type SessionRecord } from "./session-model";
import { USER_MODEL, type UserRecord } from "./user-model";

export interface ResetUser {
  _id: Types.ObjectId;
  email: string | null;
}

export interface PasswordResetRepository {
  findUserByEmail(email: string): Promise<ResetUser | null>;
  deleteResetsOfUser(userId: Types.ObjectId, session: ClientSession): Promise<void>;
  insertReset(reset: Omit<PasswordResetRecord, "usedAt">, session: ClientSession): Promise<Types.ObjectId>;
  consumeReset(tokenHash: string, now: Date, session: ClientSession): Promise<Types.ObjectId | null>;
  hasUsableReset(tokenHash: string, now: Date): Promise<boolean>;
  updatePasswordHash(userId: Types.ObjectId, passwordHash: string, session: ClientSession): Promise<boolean>;
  deleteSessionsOfUser(userId: Types.ObjectId, session: ClientSession): Promise<void>;
}

export function createPasswordResetRepository(connection: Connection): PasswordResetRepository {
  const users = () => connection.model<UserRecord>(USER_MODEL);
  const resets = () => connection.model<PasswordResetRecord>(PASSWORD_RESET_MODEL);
  const sessions = () => connection.model<SessionRecord>(SESSION_MODEL);
  return {
    findUserByEmail: (email) =>
      users().findOne({ email, deletedAt: null }, { email: 1 }).lean<ResetUser>().exec(),
    deleteResetsOfUser: async (userId, session) => {
      await resets().deleteMany({ userId }, { session });
    },
    insertReset: async (reset, session) => {
      const created = await new (resets())({ ...reset, usedAt: null }).save({ session });
      return created._id;
    },
    consumeReset: async (tokenHash, now, session) => {
      const consumed = await resets()
        .findOneAndUpdate(
          { tokenHash, usedAt: null, expiresAt: { $gt: now } },
          { $set: { usedAt: now } },
          { session },
        )
        .lean<{ userId: Types.ObjectId }>()
        .exec();
      return consumed?.userId ?? null;
    },
    hasUsableReset: async (tokenHash, now) => {
      const usable = await resets().exists({ tokenHash, usedAt: null, expiresAt: { $gt: now } });
      return usable !== null;
    },
    updatePasswordHash: async (userId, passwordHash, session) => {
      const result = await users().updateOne({ _id: userId, deletedAt: null }, { $set: { passwordHash } }, { session });
      return result.matchedCount > 0;
    },
    deleteSessionsOfUser: async (userId, session) => {
      await sessions().deleteMany({ userId }, { session });
    },
  };
}
