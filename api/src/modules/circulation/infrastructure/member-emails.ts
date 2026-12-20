import type { ClientSession, Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";

export async function findEmailsOfMembers(
  connection: Connection,
  session: ClientSession,
  memberIds: Types.ObjectId[],
): Promise<Map<string, string>> {
  const members = await connection
    .model<UserRecord>(USER_MODEL)
    .find({ _id: { $in: memberIds }, email: { $type: "string" } }, { email: 1 }, { session })
    .lean<{ _id: Types.ObjectId; email: string }[]>()
    .exec();
  return new Map(members.map((member) => [member._id.toHexString(), member.email]));
}
