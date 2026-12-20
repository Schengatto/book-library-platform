import type { ClientSession, Connection, Types } from "mongoose";
import { createWaitingCountRepository } from "#src/modules/circulation/infrastructure/waiting-count";
import { createWaitlistRepository } from "#src/modules/circulation/infrastructure/waitlist-repository";

export async function leaveAllWaitlists(
  connection: Connection,
  session: ClientSession,
  memberId: Types.ObjectId,
  now: Date,
): Promise<number> {
  const referenceIds = await createWaitlistRepository(connection).leaveAllWaitingOfMember(session, memberId, now);
  await createWaitingCountRepository(connection).decrementWaitingCounts(session, referenceIds);
  return referenceIds.length;
}
