import type { Connection, Types } from "mongoose";
import { OUTBOX_MODEL, type OutboxRecord } from "./outbox-model";

export interface PendingOutboxRow {
  _id: Types.ObjectId;
  eventKey: string;
}

export interface StaleQueuedOutboxRow extends PendingOutboxRow {
  enqueuedAt: Date;
}

export interface OutboxRelayRepository {
  findPendingRows(limit: number): Promise<PendingOutboxRow[]>;
  findStaleQueuedRows(olderThan: Date, limit: number): Promise<StaleQueuedOutboxRow[]>;
  markQueued(id: Types.ObjectId, now: Date): Promise<void>;
  markRequeued(id: Types.ObjectId, previousEnqueuedAt: Date, now: Date): Promise<void>;
}

export function createOutboxRelayRepository(connection: Connection): OutboxRelayRepository {
  const outbox = connection.model<OutboxRecord>(OUTBOX_MODEL);

  return {
    findPendingRows: (limit) =>
      outbox
        .find({ status: "PENDING" }, { eventKey: 1 })
        .sort({ _id: 1 })
        .limit(limit)
        .lean<PendingOutboxRow[]>()
        .exec(),

    findStaleQueuedRows: (olderThan, limit) =>
      outbox
        .find({ status: "QUEUED", enqueuedAt: { $lt: olderThan } }, { eventKey: 1, enqueuedAt: 1 })
        .sort({ enqueuedAt: 1 })
        .limit(limit)
        .lean<StaleQueuedOutboxRow[]>()
        .exec(),

    async markQueued(id, now) {
      await outbox.updateOne(
        { _id: id, status: "PENDING" },
        { $set: { status: "QUEUED", enqueuedAt: now } },
        { timestamps: false },
      );
    },

    async markRequeued(id, previousEnqueuedAt, now) {
      await outbox.updateOne(
        { _id: id, status: "QUEUED", enqueuedAt: previousEnqueuedAt },
        { $set: { enqueuedAt: now } },
        { timestamps: false },
      );
    },
  };
}
