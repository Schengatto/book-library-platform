import { Types, type Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import type { WaitlistStatus } from "#src/modules/circulation/domain/waitlist-entry";
import {
  WAITLIST_MODEL,
  type StoredWaitlistEntry,
  type WaitlistEntryRecord,
} from "#src/modules/circulation/infrastructure/waitlist-model";
import { FIXTURE_NOW } from "./circulation-fixtures";

export interface WaitlistEntryFixture {
  referenceId: string;
  memberId: string;
  status?: WaitlistStatus;
  joinedAt?: Date;
  closedAt?: Date | null;
  _id?: Types.ObjectId;
}

export async function insertWaitlistEntry(
  connection: Connection,
  { referenceId, memberId, status = "WAITING", joinedAt = FIXTURE_NOW, closedAt = null, _id }: WaitlistEntryFixture,
): Promise<StoredWaitlistEntry> {
  const created = await connection.model<WaitlistEntryRecord>(WAITLIST_MODEL).create({
    ...(_id ? { _id } : {}),
    referenceId: new Types.ObjectId(referenceId),
    memberId: new Types.ObjectId(memberId),
    isbn: "9780000000001",
    title: "Dune",
    author: "Frank Herbert",
    status,
    joinedAt,
    closedAt,
  });
  return created.toObject();
}

export async function readWaitingCount(connection: Connection, referenceId: string): Promise<number> {
  const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean().orFail().exec();
  return reference.waitingCount;
}
