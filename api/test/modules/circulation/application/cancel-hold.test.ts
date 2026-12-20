import { createLogger } from "#src/shared/logging/logger";
import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createCancelHold } from "#src/modules/circulation/application/cancel-hold";
import { BORROWING_MODEL, type StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { WALLET_TRANSACTION_MODEL } from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("cancelHold", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const heldBorrowing = async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    const borrowing: StoredBorrowing = await placeHoldFixture(connection, memberId, referenceId);
    return { memberId, referenceId, borrowing, borrowingId: borrowing._id.toHexString() };
  };

  const cancel = (memberId: string, borrowingId: string) =>
    createCancelHold({ connection, businessClock: clock, logger: createLogger("silent") })(memberId, borrowingId);

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(() => {
    clock.set(FIXTURE_NOW);
  });

  afterAll(async () => {
    await database.stop();
  });

  it("cancels within 48 hours, refunds the fee and frees the copy and the commitment", async () => {
    const { memberId, referenceId, borrowingId } = await heldBorrowing();
    clock.advance({ hours: 47 });

    const view = await cancel(memberId, borrowingId);

    const member = await connection.model(USER_MODEL).findById(memberId).lean();
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean();
    const refund = await connection
      .model(WALLET_TRANSACTION_MODEL)
      .findOne({ memberId, type: "HOLD_FEE_REFUND" })
      .lean();
    expect(view).toMatchObject({ id: borrowingId, status: "CANCELLED", closedAt: clock.now().toISOString() });
    expect(member).toMatchObject({ balanceCents: 1000, commitments: 0 });
    expect(reference?.committed).toBe(0);
    expect(refund).toMatchObject({
      amountCents: 300,
      balanceAfterCents: 1000,
      idempotencyKey: `hold-refund:${borrowingId}`,
      cause: { kind: "BORROWING", id: borrowingId },
    });
    await expectLedgerConsistent(connection);
  });

  it("answers NOT_FOUND for the hold of another member", async () => {
    const { borrowingId } = await heldBorrowing();
    const otherMemberId = await createMemberFixture(connection);

    await expect(cancel(otherMemberId, borrowingId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("answers NOT_FOUND for an unknown id and for an id that is not an ObjectId", async () => {
    const memberId = await createMemberFixture(connection);

    await expect(cancel(memberId, new Types.ObjectId().toHexString())).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(cancel(memberId, "not-an-id")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("answers NOT_FOUND for a hold that is already cancelled and refunds only once", async () => {
    const { memberId, borrowingId } = await heldBorrowing();
    await cancel(memberId, borrowingId);

    await expect(cancel(memberId, borrowingId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    const refunds = await connection.model(WALLET_TRANSACTION_MODEL).countDocuments({ memberId, type: "HOLD_FEE_REFUND" });
    expect(refunds).toBe(1);
  });

  it("answers HOLD_EXPIRED for a hold the job already expired and keeps the fee", async () => {
    const { memberId, borrowing, borrowingId } = await heldBorrowing();
    await connection.model(BORROWING_MODEL).updateOne({ _id: borrowing._id }, { $set: { status: "EXPIRED", active: false } });

    await expect(cancel(memberId, borrowingId)).rejects.toMatchObject({ code: "HOLD_EXPIRED", status: 409 });

    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 700 });
  });

  it("answers NOT_FOUND for a loan that is already collected", async () => {
    const { memberId, borrowing, borrowingId } = await heldBorrowing();
    await connection.model(BORROWING_MODEL).updateOne({ _id: borrowing._id }, { $set: { status: "ON_LOAN" } });

    await expect(cancel(memberId, borrowingId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });
});
