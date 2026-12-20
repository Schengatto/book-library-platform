import { Types, type ClientSession, type Connection } from "mongoose";
import { createHoldRepository } from "#src/modules/circulation/infrastructure/hold-repository";
import { recordWaitlistJoin } from "#src/modules/circulation/infrastructure/member-waitlist-joins";
import { createWaitingCountRepository } from "#src/modules/circulation/infrastructure/waiting-count";
import { createWaitlistReads } from "#src/modules/circulation/infrastructure/waitlist-reads";
import { createWaitlistRepository } from "#src/modules/circulation/infrastructure/waitlist-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isDuplicateKeyError } from "#src/shared/db/duplicate-key";
import { AppError } from "#src/shared/errors/app-error";
import { toReferenceObjectId } from "./reference-object-id";
import { toWaitlistEntryView, type WaitlistEntryView } from "./waitlist-queries";

export interface JoinWaitlistDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export type JoinWaitlist = (memberId: string, referenceId: string) => Promise<WaitlistEntryView>;

export function createJoinWaitlist({ connection, businessClock }: JoinWaitlistDependencies): JoinWaitlist {
  const holds = createHoldRepository(connection);
  const counts = createWaitingCountRepository(connection);
  const waitlist = createWaitlistRepository(connection);
  const reads = createWaitlistReads(connection);

  async function explainNoWaiting(session: ClientSession, referenceId: Types.ObjectId): Promise<AppError> {
    if (!(await holds.referenceExists(session, referenceId))) {
      return new AppError("NOT_FOUND", 404, "Reference not found");
    }
    return new AppError("COPY_AVAILABLE", 409, "A copy is available, place a hold instead");
  }

  return async (memberId, referenceId) => {
    const referenceObjectId = toReferenceObjectId(referenceId);
    const memberObjectId = new Types.ObjectId(memberId);

    return connection.transaction(async (session) => {
      const joinedAt = businessClock.now();
      if (!(await recordWaitlistJoin(connection, session, memberObjectId))) {
        throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
      }
      const reference = await counts.incrementWaitingIfNoFreeCopy(session, referenceObjectId);
      if (!reference) {
        throw await explainNoWaiting(session, referenceObjectId);
      }
      if (await holds.findActiveBorrowing(memberObjectId, referenceObjectId, session)) {
        throw new AppError("ALREADY_HAS_REFERENCE", 409, "You already have this book");
      }
      const entry = await waitlist
        .insertWaiting(session, {
          referenceId: referenceObjectId,
          memberId: memberObjectId,
          isbn: reference.isbn,
          title: reference.title,
          author: reference.author,
          status: "WAITING",
          joinedAt,
          closedAt: null,
        })
        .catch((error: unknown) => {
          throw isDuplicateKeyError(error) ? new AppError("ALREADY_WAITING", 409, "You are already on this waitlist") : error;
        });
      return toWaitlistEntryView(entry, await reads.positionOf(session, entry));
    });
  };
}
