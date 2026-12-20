import { Types, type Connection } from "mongoose";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { BORROWING_MODEL, type StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { createMemberFixture, createReferenceFixture } from "./circulation-fixtures";
import { placeHoldFixture } from "./hold-fixtures";

export interface LoanFixtureOptions {
  memberId?: string;
  balanceCents?: number;
  retailPriceCents?: number;
  copies?: number;
}

export interface LoanFixture {
  memberId: string;
  referenceId: string;
  borrowingId: string;
}

export async function createLoanFixture(
  connection: Connection,
  clock: BusinessClock,
  { memberId, balanceCents = 1000, retailPriceCents = 2000, copies = 2 }: LoanFixtureOptions = {},
): Promise<LoanFixture> {
  const loanMemberId = memberId ?? (await createMemberFixture(connection, { balanceCents }));
  const referenceId = await createReferenceFixture(connection, { copies });
  await connection.model(REFERENCE_MODEL).updateOne({ _id: referenceId }, { $set: { retailPriceCents } });
  const borrowing = await placeHoldFixture(connection, loanMemberId, referenceId, clock.now());
  const borrowingId = borrowing._id.toHexString();
  await createConfirmPickup({ connection, businessClock: clock })(borrowingId);
  return { memberId: loanMemberId, referenceId, borrowingId };
}

export function findStoredBorrowing(connection: Connection, borrowingId: string): Promise<StoredBorrowing> {
  return connection
    .model<StoredBorrowing>(BORROWING_MODEL)
    .findById(new Types.ObjectId(borrowingId))
    .lean()
    .orFail()
    .exec();
}
