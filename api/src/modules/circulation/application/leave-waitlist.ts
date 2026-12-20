import { Types, type Connection } from "mongoose";
import { createWaitingCountRepository } from "#src/modules/circulation/infrastructure/waiting-count";
import { createWaitlistRepository } from "#src/modules/circulation/infrastructure/waitlist-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { toReferenceObjectId } from "./reference-object-id";

export interface LeaveWaitlistDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export type LeaveWaitlist = (memberId: string, referenceId: string) => Promise<void>;

export function createLeaveWaitlist({ connection, businessClock }: LeaveWaitlistDependencies): LeaveWaitlist {
  const counts = createWaitingCountRepository(connection);
  const waitlist = createWaitlistRepository(connection);

  return async (memberId, referenceId) => {
    const referenceObjectId = toReferenceObjectId(referenceId);
    const membership = { memberId: new Types.ObjectId(memberId), referenceId: referenceObjectId };
    const closedAt = businessClock.now();

    await connection.transaction(async (session) => {
      if (await waitlist.closeWaiting(session, membership, "LEFT", closedAt)) {
        await counts.decrementWaitingCount(session, referenceObjectId);
      }
    });
  };
}
