import type { ClientSession } from "mongoose";
import type { ReleaseStatus } from "#src/modules/circulation/domain/borrowing-status";
import { releaseFilter } from "#src/modules/circulation/domain/release-filter";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { createReleaseRepository, type ReleasedMember } from "#src/modules/circulation/infrastructure/release-repository";
import { serveFreeCopies, type ServeWaitlistDependencies } from "./serve-waitlist";

export async function releaseCopy(
  dependencies: ServeWaitlistDependencies,
  session: ClientSession,
  borrowing: StoredBorrowing,
  newStatus: ReleaseStatus,
  now: Date,
): Promise<ReleasedMember | null> {
  const releases = createReleaseRepository(dependencies.connection);

  const closed = await releases.closeBorrowing(session, releaseFilter(borrowing._id, newStatus, now), newStatus, now);
  if (!closed) {
    return null;
  }
  await releases.uncommitCopy(session, borrowing.referenceId);
  const member = await releases.releaseMemberCommitment(session, borrowing.memberId);
  if (!member) {
    throw new Error("Member not found or without commitments while releasing a copy");
  }
  await serveFreeCopies(dependencies, session, borrowing.referenceId, now);
  return member;
}
