import type { ClientSession, Connection, Types } from "mongoose";
import { createHoldRepository } from "#src/modules/circulation/infrastructure/hold-repository";

export type UnservableReason = "MEMBER_GONE" | "ALREADY_HAS_REFERENCE";

export async function findUnservableReason(
  connection: Connection,
  session: ClientSession,
  memberId: Types.ObjectId,
  referenceId: Types.ObjectId,
): Promise<UnservableReason | null> {
  const holds = createHoldRepository(connection);
  const member = await holds.findMemberEmail(session, memberId);
  if (!member || member.email === null) {
    return "MEMBER_GONE";
  }
  const alreadyHeld = await holds.findActiveBorrowing(memberId, referenceId, session);
  return alreadyHeld ? "ALREADY_HAS_REFERENCE" : null;
}
