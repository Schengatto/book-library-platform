import type { ClientSession, Connection } from "mongoose";
import type { ReleaseStatus } from "#src/modules/circulation/domain/borrowing-status";
import { releaseFilter } from "#src/modules/circulation/domain/release-filter";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { createReleaseRepository, type ReleasedMember } from "#src/modules/circulation/infrastructure/release-repository";

export async function releaseCopy(
  connection: Connection,
  session: ClientSession,
  borrowing: StoredBorrowing,
  newStatus: ReleaseStatus,
  now: Date,
): Promise<ReleasedMember | null> {
  const releases = createReleaseRepository(connection);

  const closed = await releases.closeBorrowing(session, releaseFilter(borrowing._id, newStatus, now), newStatus, now);
  if (!closed) {
    return null;
  }
  await releases.uncommitCopy(session, borrowing.referenceId);
  const member = await releases.releaseMemberCommitment(session, borrowing.memberId);
  if (!member) {
    throw new Error("Member not found or without commitments while releasing a copy");
  }
  return member;
}
