import type { ClientSession, Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import type { DueSoonWindow, ReminderBook } from "#src/modules/circulation/domain/reminders";
import { BORROWING_MODEL, type BorrowingRecord } from "./borrowing-model";

export type ReminderFlag = "dueSoonQueued" | "overdueQueued";

export interface ReminderCandidate extends ReminderBook {
  id: Types.ObjectId;
  memberId: Types.ObjectId;
}

export interface ReminderPosition {
  dueDate: string;
  id: Types.ObjectId;
}

export interface ReminderRepository {
  findDueSoon(window: DueSoonWindow, limit: number, after: ReminderPosition | null): Promise<ReminderCandidate[]>;
  findOverdue(cutoff: string, limit: number, after: ReminderPosition | null): Promise<ReminderCandidate[]>;
  markQueued(session: ClientSession, borrowingId: Types.ObjectId, flag: ReminderFlag): Promise<boolean>;
  findMemberEmail(session: ClientSession, memberId: Types.ObjectId): Promise<string | null>;
}

interface DueDateRange {
  $gte?: string;
  $lte: string;
}

function afterPosition(after: ReminderPosition | null) {
  if (!after) {
    return {};
  }
  return { $or: [{ dueDate: { $gt: after.dueDate } }, { dueDate: after.dueDate, _id: { $gt: after.id } }] };
}

export function createReminderRepository(connection: Connection): ReminderRepository {
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  async function findBatch(
    flag: ReminderFlag,
    dueDate: DueDateRange,
    limit: number,
    after: ReminderPosition | null,
  ): Promise<ReminderCandidate[]> {
    const loans = await borrowings()
      .find({ status: "ON_LOAN", dueDate, [flag]: false, ...afterPosition(after) })
      .sort({ dueDate: 1, _id: 1 })
      .limit(limit)
      .lean()
      .exec();
    return loans.flatMap(({ _id, memberId, title, author, dueDate: loanDueDate }) =>
      loanDueDate === null ? [] : [{ id: _id, memberId, title, author, dueDate: loanDueDate }],
    );
  }

  return {
    findDueSoon: (window, limit, after) =>
      findBatch("dueSoonQueued", { $gte: window.from, $lte: window.to }, limit, after),

    findOverdue: (cutoff, limit, after) => findBatch("overdueQueued", { $lte: cutoff }, limit, after),

    async markQueued(session, borrowingId, flag) {
      const result = await borrowings().updateOne(
        { _id: borrowingId, status: "ON_LOAN", [flag]: false },
        { $set: { [flag]: true } },
        { session },
      );
      return result.modifiedCount === 1;
    },

    async findMemberEmail(session, memberId) {
      const member = await connection
        .model<UserRecord>(USER_MODEL)
        .findById(memberId, { email: 1 })
        .session(session)
        .lean()
        .exec();
      return member?.email ?? null;
    },
  };
}
