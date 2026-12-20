import type { ClientSession, Connection, Types } from "mongoose";
import type { BorrowingSource } from "#src/modules/circulation/domain/borrowing-status";
import { closingStatus } from "#src/modules/circulation/domain/waitlist-entry";
import { createWaitingCountRepository } from "#src/modules/circulation/infrastructure/waiting-count";
import { createWaitlistRepository } from "#src/modules/circulation/infrastructure/waitlist-repository";

export interface CloseWaitingEntryInput {
  memberId: Types.ObjectId;
  referenceId: Types.ObjectId;
  source: BorrowingSource;
  now: Date;
}

export async function closeWaitingEntry(
  connection: Connection,
  session: ClientSession,
  { memberId, referenceId, source, now }: CloseWaitingEntryInput,
): Promise<void> {
  const closed = await createWaitlistRepository(connection).closeWaiting(
    session,
    { memberId, referenceId },
    closingStatus(source),
    now,
  );
  if (closed) {
    await createWaitingCountRepository(connection).decrementWaitingCount(session, referenceId);
  }
}
