import type { ClientSession, Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { MAX_COMMITMENTS } from "#src/modules/circulation/domain/hold-eligibility";
import { HOLD_FEE_CENTS } from "#src/modules/wallet/domain/fees";
import { BORROWING_MODEL, type BorrowingRecord, type StoredBorrowing } from "./borrowing-model";

export interface ChargedMember {
  email: string | null;
  balanceCents: number;
}

export interface HeldReference {
  isbn: string;
  title: string;
  author: string;
}

export interface MemberStandingRead {
  commitments: number;
  balanceCents: number;
}

export interface HoldRepository {
  chargeMemberForHold(session: ClientSession, memberId: Types.ObjectId): Promise<ChargedMember | null>;
  commitCopy(session: ClientSession, referenceId: Types.ObjectId): Promise<HeldReference | null>;
  insertBorrowing(session: ClientSession, borrowing: BorrowingRecord): Promise<StoredBorrowing>;
  findMemberStanding(session: ClientSession, memberId: Types.ObjectId): Promise<MemberStandingRead | null>;
  findMemberEmail(session: ClientSession, memberId: Types.ObjectId): Promise<{ email: string | null } | null>;
  referenceExists(session: ClientSession, referenceId: Types.ObjectId): Promise<boolean>;
  hasFreeCopyAndWaiters(session: ClientSession, referenceId: Types.ObjectId): Promise<boolean>;
  findActiveBorrowing(
    memberId: Types.ObjectId | string,
    referenceId: Types.ObjectId | string,
    session?: ClientSession,
  ): Promise<StoredBorrowing | null>;
}

export function createHoldRepository(connection: Connection): HoldRepository {
  const users = () => connection.model<UserRecord>(USER_MODEL);
  const references = () => connection.model<ReferenceRecord>(REFERENCE_MODEL);
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  return {
    chargeMemberForHold(session, memberId) {
      return users()
        .findOneAndUpdate(
          { _id: memberId, role: "MEMBER", commitments: { $lt: MAX_COMMITMENTS }, balanceCents: { $gte: HOLD_FEE_CENTS } },
          { $inc: { commitments: 1, balanceCents: -HOLD_FEE_CENTS } },
          { returnDocument: "after", session, projection: { email: 1, balanceCents: 1 } },
        )
        .lean()
        .exec();
    },

    commitCopy(session, referenceId) {
      return references()
        .findOneAndUpdate(
          { _id: referenceId, $expr: { $lt: ["$committed", "$copies"] } },
          { $inc: { committed: 1 } },
          { returnDocument: "after", session, projection: { isbn: 1, title: 1, author: 1 } },
        )
        .lean()
        .exec();
    },

    async insertBorrowing(session, borrowing) {
      const saved = await new (borrowings())(borrowing).save({ session });
      return saved.toObject();
    },

    findMemberStanding(session, memberId) {
      return users()
        .findOne({ _id: memberId, role: "MEMBER" }, { commitments: 1, balanceCents: 1 })
        .session(session)
        .lean()
        .exec();
    },

    findMemberEmail(session, memberId) {
      return users()
        .findOne({ _id: memberId, role: "MEMBER" }, { email: 1 })
        .session(session)
        .lean()
        .exec();
    },

    async referenceExists(session, referenceId) {
      return (await references().exists({ _id: referenceId }).session(session)) !== null;
    },

    async hasFreeCopyAndWaiters(session, referenceId) {
      const free = await references()
        .exists({ _id: referenceId, waitingCount: { $gt: 0 }, $expr: { $lt: ["$committed", "$copies"] } })
        .session(session);
      return free !== null;
    },

    findActiveBorrowing(memberId, referenceId, session) {
      return borrowings()
        .findOne({ memberId, referenceId, active: true })
        .session(session ?? null)
        .lean()
        .exec();
    },
  };
}
