import type { ClientSession, Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";

export async function recordWaitlistJoin(
  connection: Connection,
  session: ClientSession,
  memberId: Types.ObjectId,
): Promise<boolean> {
  const result = await connection
    .model<UserRecord>(USER_MODEL)
    .updateOne({ _id: memberId, role: "MEMBER", deletedAt: null }, { $inc: { waitlistJoins: 1 } }, { session })
    .exec();
  return result.matchedCount === 1;
}
