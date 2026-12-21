import type { ClientSession, Connection, Types } from "mongoose";
import { isDuplicateKeyError } from "#src/shared/db/duplicate-key";
import {
  CATALOGUE_IMPORT_LOCK_ID,
  IMPORT_LOCK_LEASE_MS,
  IMPORT_LOCK_MODEL,
  type ImportLockRecord,
} from "./import-lock-model";

export interface ImportLockRepository {
  acquire(runId: Types.ObjectId, now: Date, session?: ClientSession): Promise<boolean>;
  renew(runId: Types.ObjectId, now: Date): Promise<boolean>;
  release(runId: Types.ObjectId): Promise<void>;
  findHolderRunId(): Promise<Types.ObjectId | null>;
}

export function createImportLockRepository(connection: Connection): ImportLockRepository {
  const locks = () => connection.model<ImportLockRecord>(IMPORT_LOCK_MODEL);
  return {
    async acquire(runId, now, session) {
      try {
        await locks().findOneAndUpdate(
          { _id: CATALOGUE_IMPORT_LOCK_ID, lockedUntil: { $lt: now } },
          { $set: { runId, lockedUntil: new Date(now.getTime() + IMPORT_LOCK_LEASE_MS) } },
          { upsert: true, ...(session ? { session } : {}) },
        );
        return true;
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          return false;
        }
        throw error;
      }
    },
    async renew(runId, now) {
      const result = await locks().updateOne(
        { _id: CATALOGUE_IMPORT_LOCK_ID, runId },
        { $set: { lockedUntil: new Date(now.getTime() + IMPORT_LOCK_LEASE_MS) } },
      );
      return result.matchedCount === 1;
    },
    async release(runId) {
      await locks().deleteOne({ _id: CATALOGUE_IMPORT_LOCK_ID, runId });
    },
    async findHolderRunId() {
      const holder = await locks().findById(CATALOGUE_IMPORT_LOCK_ID).lean().exec();
      return holder?.runId ?? null;
    },
  };
}
