import type { Connection, Types } from "mongoose";
import { SESSION_MODEL, type SessionRecord } from "./session-model";
import { USER_MODEL, type UserRecord } from "./user-model";

export type StoredUser = UserRecord & { _id: Types.ObjectId };
export type StoredSession = SessionRecord & { _id: Types.ObjectId };

export interface AuthRepository {
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(userId: Types.ObjectId): Promise<StoredUser | null>;
  insertMember(member: { email: string; passwordHash: string; createdAt: Date }): Promise<StoredUser>;
  insertSession(session: SessionRecord): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<StoredSession | null>;
  refreshSession(sessionId: Types.ObjectId, lastSeenAt: Date, expiresAt: Date): Promise<void>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
}

export function createAuthRepository(connection: Connection): AuthRepository {
  const users = () => connection.model<UserRecord>(USER_MODEL);
  const sessions = () => connection.model<SessionRecord>(SESSION_MODEL);
  return {
    findUserByEmail: (email) => users().findOne({ email, deletedAt: null }).lean<StoredUser>().exec(),
    findUserById: (userId) => users().findOne({ _id: userId, deletedAt: null }).lean<StoredUser>().exec(),
    insertMember: async ({ email, passwordHash, createdAt }) => {
      const member: UserRecord = { role: "MEMBER", email, passwordHash, balanceCents: 0, commitments: 0, deletedAt: null, createdAt };
      const UserModel = users();
      const created = await new UserModel(member).save({ timestamps: false });
      return created.toObject<StoredUser>();
    },
    insertSession: async (session) => {
      await sessions().create([session], { timestamps: false });
    },
    findSessionByTokenHash: (tokenHash) => sessions().findOne({ tokenHash }).lean<StoredSession>().exec(),
    refreshSession: async (sessionId, lastSeenAt, expiresAt) => {
      await sessions().updateOne({ _id: sessionId }, { $set: { lastSeenAt, expiresAt } });
    },
    deleteSessionByTokenHash: async (tokenHash) => {
      await sessions().deleteOne({ tokenHash });
    },
  };
}
