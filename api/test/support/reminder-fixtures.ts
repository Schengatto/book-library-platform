import { Types, type Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { insertBorrowingRows } from "./borrowing-fixtures";

export async function insertOnLoanMembers(connection: Connection, count: number, dueDate: string): Promise<Types.ObjectId[]> {
  const members = await connection.model<UserRecord>(USER_MODEL).insertMany(
    Array.from({ length: count }, (_, index) => ({
      role: "MEMBER",
      email: `reminder-${String(index)}@library.test`,
      passwordHash: null,
      balanceCents: 0,
      commitments: 1,
      deletedAt: null,
    })),
  );
  await insertBorrowingRows(
    connection,
    members.map((member) => ({
      memberId: member._id,
      referenceId: new Types.ObjectId(),
      status: "ON_LOAN",
      dueDate,
    })),
  );
  return members.map((member) => member._id);
}
