import { Types, type Connection } from "mongoose";
import { registerHoldExpiry } from "#src/jobs/hold-expiry";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createExpireHolds, EXPIRY_BATCH_SIZE } from "#src/modules/circulation/application/expire-holds";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { WALLET_TRANSACTION_MODEL } from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { insertBorrowingRows } from "../../../support/borrowing-fixtures";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("hold expiry job", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const outboxRows = (borrowingId: string) =>
    connection.model<OutboxRecord>(OUTBOX_MODEL).find({ eventKey: `hold-expired:${borrowingId}` }).lean();

  const statusOf = async (borrowingId: string) =>
    (await connection.model<BorrowingRecord>(BORROWING_MODEL).findById(borrowingId).lean())?.status;

  const placeFundedHold = async (placedAt: Date) => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection, { title: "Dune", author: "Frank Herbert" });
    const borrowing = await placeHoldFixture(connection, memberId, referenceId, placedAt);
    return { memberId, referenceId, borrowingId: borrowing._id.toHexString() };
  };

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(async () => {
    clock.set(FIXTURE_NOW);
    await connection.model(BORROWING_MODEL).deleteMany({});
  });

  afterAll(async () => {
    await database.stop();
  });

  it("registers the scheduler every 30 seconds", async () => {
    const queue = new InMemoryJobQueue();
    const schedule = jest.spyOn(queue, "schedule");

    await registerHoldExpiry(queue, { connection, businessClock: clock, logger: createLogger("silent") });

    expect(schedule).toHaveBeenCalledWith("scheduled", "hold-expiry", 30_000, "hold-expiry");
  });

  it("expires a hold 48 hours and 1 second after it was placed, gives the copy back and keeps the fee", async () => {
    const queue = new InMemoryJobQueue();
    await registerHoldExpiry(queue, { connection, businessClock: clock, logger: createLogger("silent") });
    const { memberId, referenceId, borrowingId } = await placeFundedHold(FIXTURE_NOW);
    clock.set(new Date(FIXTURE_NOW.getTime() + 48 * 3_600_000 + 1000));

    await queue.tick("hold-expiry");

    const member = await connection.model(USER_MODEL).findById(memberId).lean();
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean();
    const [event] = await outboxRows(borrowingId);
    expect(await statusOf(borrowingId)).toBe("EXPIRED");
    expect(reference?.committed).toBe(0);
    expect(member).toMatchObject({ balanceCents: 700, commitments: 0 });
    expect(await connection.model(WALLET_TRANSACTION_MODEL).countDocuments({ memberId, type: "HOLD_FEE_REFUND" })).toBe(0);
    expect(event).toMatchObject({ template: "hold-expired", status: "PENDING", data: { title: "Dune", author: "Frank Herbert" } });
    await expectLedgerConsistent(connection);
  });

  it("changes nothing on a second tick", async () => {
    const queue = new InMemoryJobQueue();
    await registerHoldExpiry(queue, { connection, businessClock: clock, logger: createLogger("silent") });
    const { memberId, referenceId, borrowingId } = await placeFundedHold(FIXTURE_NOW);
    clock.advance({ hours: 49 });
    await queue.tick("hold-expiry");

    await queue.tick("hold-expiry");

    const member = await connection.model(USER_MODEL).findById(memberId).lean();
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean();
    expect(await outboxRows(borrowingId)).toHaveLength(1);
    expect(member).toMatchObject({ balanceCents: 700, commitments: 0 });
    expect(reference?.committed).toBe(0);
  });

  it("leaves a hold that has not reached its expiry", async () => {
    const { borrowingId } = await placeFundedHold(FIXTURE_NOW);
    clock.advance({ hours: 47 });

    const expired = await createExpireHolds({ connection, businessClock: clock, logger: createLogger("silent") })();

    expect(expired).toBe(0);
    expect(await statusOf(borrowingId)).toBe("HELD");
  });

  it("expires every hold across batches, including holds sharing the same expiry", async () => {
    const holdCount = EXPIRY_BATCH_SIZE + 5;
    const references = await Promise.all(
      Array.from({ length: holdCount }, () => createReferenceFixture(connection, { committed: 1 })),
    );
    const memberId = await createMemberFixture(connection, { balanceCents: 0, commitments: holdCount });
    await insertBorrowingRows(
      connection,
      references.map((referenceId) => ({
        memberId: new Types.ObjectId(memberId),
        referenceId: new Types.ObjectId(referenceId),
      })),
    );
    clock.advance({ days: 3 });

    const expired = await createExpireHolds({ connection, businessClock: clock, logger: createLogger("silent") })();

    expect(expired).toBe(holdCount);
    expect(await connection.model(BORROWING_MODEL).countDocuments({ memberId, status: "EXPIRED" })).toBe(holdCount);
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ commitments: 0 });
    expect(await connection.model(REFERENCE_MODEL).countDocuments({ _id: { $in: references }, committed: { $ne: 0 } })).toBe(0);
  }, 60_000);

  it("expires the other holds when one hold fails, then reports the failure", async () => {
    const broken = await placeFundedHold(FIXTURE_NOW);
    const healthy = await placeFundedHold(new Date(FIXTURE_NOW.getTime() + 1000));
    await connection.model(USER_MODEL).deleteOne({ _id: broken.memberId });
    clock.advance({ days: 3 });

    await expect(createExpireHolds({ connection, businessClock: clock, logger: createLogger("silent") })()).rejects.toBeInstanceOf(AggregateError);

    expect(await statusOf(healthy.borrowingId)).toBe("EXPIRED");
    expect(await statusOf(broken.borrowingId)).toBe("HELD");
  });
});
