import type { Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { OPEN_OUTBOX_STATUSES, OUTBOX_MODEL, type OutboxRecord } from "./outbox-model";

const CLAIM_LEASE_MS = 60_000;

export type OutboxRow = OutboxRecord & { _id: Types.ObjectId };
export type ClaimedOutboxRow = OutboxRow & { claimedUntil: Date };

export interface OutboxDeliveryRepository {
  findOutboxRow(id: string): Promise<OutboxRow | null>;
  isRecipientDeleted(userId: Types.ObjectId): Promise<boolean>;
  claimOutboxRow(id: string, now: Date): Promise<ClaimedOutboxRow | null>;
  releaseClaim(id: string, claimedUntil: Date): Promise<void>;
  markSent(id: string, now: Date): Promise<void>;
  markDropped(id: string): Promise<void>;
  markFailed(id: string, claimedUntil: Date, lastError: string): Promise<boolean>;
}

export function createOutboxDeliveryRepository(connection: Connection): OutboxDeliveryRepository {
  const outbox = connection.model<OutboxRecord>(OUTBOX_MODEL);
  const users = connection.model<UserRecord>(USER_MODEL);

  async function finalize(
    id: string,
    fields: Partial<OutboxRecord>,
    leaseFilter: { claimedUntil?: Date } = {},
  ): Promise<boolean> {
    const result = await outbox.updateOne(
      { _id: id, status: { $in: OPEN_OUTBOX_STATUSES }, ...leaseFilter },
      { $set: { ...fields, claimedUntil: null }, $unset: { "data.resetUrl": "" } },
      { timestamps: false },
    );
    return result.modifiedCount === 1;
  }

  return {
    findOutboxRow: (id) => outbox.findById(id).lean<OutboxRow>().exec(),

    async isRecipientDeleted(userId) {
      const user = await users.findById(userId, { deletedAt: 1 }).lean().exec();
      if (user === null) return true;
      return user.deletedAt instanceof Date;
    },

    claimOutboxRow: (id, now) =>
      outbox
        .findOneAndUpdate(
          {
            _id: id,
            status: { $in: OPEN_OUTBOX_STATUSES },
            $or: [{ claimedUntil: null }, { claimedUntil: { $lte: now } }],
          },
          { $set: { claimedUntil: new Date(now.getTime() + CLAIM_LEASE_MS) } },
          { returnDocument: "after", timestamps: false },
        )
        .lean<ClaimedOutboxRow>()
        .exec(),

    async releaseClaim(id, claimedUntil) {
      await outbox.updateOne(
        { _id: id, status: { $in: OPEN_OUTBOX_STATUSES }, claimedUntil },
        { $set: { claimedUntil: null } },
        { timestamps: false },
      );
    },

    async markSent(id, now) {
      await finalize(id, { status: "SENT", sentAt: now });
    },

    async markDropped(id) {
      await finalize(id, { status: "DROPPED" });
    },

    markFailed: (id, claimedUntil, lastError) => finalize(id, { status: "FAILED", lastError }, { claimedUntil }),
  };
}
