import { createLogger } from "#src/shared/logging/logger";
import type { Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createCancelHold } from "#src/modules/circulation/application/cancel-hold";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { createExpireHolds } from "#src/modules/circulation/application/expire-holds";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("hold transitions under concurrency", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const heldBorrowing = async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    const borrowing = await placeHoldFixture(connection, memberId, referenceId, FIXTURE_NOW);
    return { memberId, referenceId, borrowingId: borrowing._id.toHexString(), expiresAt: borrowing.holdExpiresAt };
  };

  const pickup = (borrowingId: string) => createConfirmPickup({ connection, businessClock: clock })(borrowingId);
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

  it("gives one winner and a NOT_FOUND loser when pickup and cancel race just before expiry", async () => {
    const { memberId, referenceId, borrowingId, expiresAt } = await heldBorrowing();
    clock.set(new Date(expiresAt.getTime() - 1));

    const outcomes = await Promise.allSettled([pickup(borrowingId), cancel(memberId, borrowingId)]);

    const winners = outcomes.filter((outcome) => outcome.status === "fulfilled");
    const losers = outcomes.filter((outcome) => outcome.status === "rejected");
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0]?.reason).toMatchObject({ code: "NOT_FOUND", status: 404 });
    const stored = await connection.model<BorrowingRecord>(BORROWING_MODEL).findById(borrowingId).lean();
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean();
    const member = await connection.model<UserRecord>(USER_MODEL).findById(memberId).lean();
    const cancelledWon = stored?.status === "CANCELLED";
    expect(reference?.committed).toBe(cancelledWon ? 0 : 1);
    expect(member?.commitments).toBe(cancelledWon ? 0 : 1);
    await expectLedgerConsistent(connection);
  });

  it("lets expiry win at the expiry instant and refuses pickup and cancel with HOLD_EXPIRED", async () => {
    const { memberId, referenceId, borrowingId, expiresAt } = await heldBorrowing();
    clock.set(expiresAt);

    const expired = await createExpireHolds({ connection, businessClock: clock, logger: createLogger("silent") })();

    await expect(pickup(borrowingId)).rejects.toMatchObject({ code: "HOLD_EXPIRED", status: 409 });
    await expect(cancel(memberId, borrowingId)).rejects.toMatchObject({ code: "HOLD_EXPIRED", status: 409 });
    expect(expired).toBeGreaterThanOrEqual(1);
    expect(await connection.model(BORROWING_MODEL).findById(borrowingId).lean()).toMatchObject({ status: "EXPIRED" });
    expect(await connection.model(REFERENCE_MODEL).findById(referenceId).lean()).toMatchObject({ committed: 0 });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ commitments: 0 });
    await expectLedgerConsistent(connection);
  });
});
