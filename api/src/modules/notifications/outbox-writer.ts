import type { ClientSession, Connection, Types } from "mongoose";
import { OUTBOX_MODEL, type OutboxRecord } from "./outbox-model";

export interface OutboxEventInput {
  eventKey: string;
  event: string;
  userId: Types.ObjectId;
  to: string;
  template: string;
  data: Record<string, unknown>;
  createdAt: Date;
}

export async function writeOutboxEvent(
  connection: Connection,
  session: ClientSession,
  event: OutboxEventInput,
): Promise<void> {
  const { eventKey, ...fields } = event;
  await connection.model<OutboxRecord>(OUTBOX_MODEL).updateOne(
    { eventKey },
    {
      $setOnInsert: {
        ...fields,
        status: "PENDING",
        enqueuedAt: null,
        claimedUntil: null,
        lastError: null,
        sentAt: null,
      },
    },
    { upsert: true, session, timestamps: false },
  );
}
