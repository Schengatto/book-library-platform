import type { ClientSession, Connection, Types } from "mongoose";
import { writeWaitlistCancelled } from "#src/modules/circulation/infrastructure/circulation-events";
import { findEmailsOfMembers } from "#src/modules/circulation/infrastructure/member-emails";
import { createWaitlistRepository } from "#src/modules/circulation/infrastructure/waitlist-repository";

export async function cancelReferenceWaitlist(
  connection: Connection,
  session: ClientSession,
  referenceId: Types.ObjectId,
  now: Date,
): Promise<number> {
  const cancelled = await createWaitlistRepository(connection).cancelAllWaitingOfReference(session, referenceId, now);
  if (cancelled.length === 0) {
    return 0;
  }
  const emails = await findEmailsOfMembers(
    connection,
    session,
    cancelled.map((entry) => entry.memberId),
  );
  for (const entry of cancelled) {
    const memberEmail = emails.get(entry.memberId.toHexString());
    if (memberEmail !== undefined) {
      await writeWaitlistCancelled(connection, session, entry, memberEmail, now);
    }
  }
  return cancelled.length;
}
