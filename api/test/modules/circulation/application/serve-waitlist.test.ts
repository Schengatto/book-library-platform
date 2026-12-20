import { Types, type Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createCancelHold } from "#src/modules/circulation/application/cancel-hold";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { serveFreeCopies } from "#src/modules/circulation/application/serve-waitlist";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { createLoanFixture } from "../../../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { assertWaitlistConsistent } from "../../../support/waitlist-check";
import { insertWaitlistEntry, readWaitingCount } from "../../../support/waitlist-fixtures";

describe("serveWaitlist", () => {
  let database: TestDatabase;
  let connection: Connection;
  let clock: FakeClock;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  beforeEach(() => {
    clock = new FakeClock(FIXTURE_NOW);
  });

  const minutesAfterFixture = (minutes: number): Date => new Date(FIXTURE_NOW.getTime() + minutes * 60_000);

  const cancelHoldOf = async (holderId: string, referenceId: string): Promise<void> => {
    const holder = await placeHoldFixture(connection, holderId, referenceId, clock.now());
    await createCancelHold({ connection, businessClock: clock, logger: createLogger("silent") })(
      holderId,
      holder._id.toHexString(),
    );
  };

  const waitingEntry = (memberId: string, referenceId: string): Promise<WaitlistEntryRecord | null> =>
    connection
      .model<WaitlistEntryRecord>(WAITLIST_MODEL)
      .findOne({ memberId: new Types.ObjectId(memberId), referenceId: new Types.ObjectId(referenceId) })
      .lean()
      .exec();

  const holdOf = (memberId: string, referenceId: string): Promise<BorrowingRecord | null> =>
    connection
      .model<BorrowingRecord>(BORROWING_MODEL)
      .findOne({ memberId: new Types.ObjectId(memberId), referenceId: new Types.ObjectId(referenceId), active: true })
      .lean()
      .exec();

  const standingOf = async (memberId: string): Promise<Pick<UserRecord, "balanceCents" | "commitments">> => {
    const member = await connection.model<UserRecord>(USER_MODEL).findById(memberId).lean().orFail().exec();
    return { balanceCents: member.balanceCents, commitments: member.commitments };
  };

  const readReference = (referenceId: string): Promise<ReferenceRecord> =>
    connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean().orFail().exec();

  const countOutboxRows = (): Promise<number> => connection.model(OUTBOX_MODEL).countDocuments().exec();

  it("reads the next batch when the first 20 candidates are all ineligible", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    await connection
      .model(REFERENCE_MODEL)
      .updateOne({ _id: referenceId }, { $set: { waitingCount: 23 } })
      .exec();
    const holderId = await createMemberFixture(connection);
    const brokeIds: string[] = [];
    for (let index = 0; index < 22; index += 1) {
      const memberId = await createMemberFixture(connection, { balanceCents: 100 });
      brokeIds.push(memberId);
      await insertWaitlistEntry(connection, { referenceId, memberId, joinedAt: minutesAfterFixture(index) });
    }
    const eligibleId = await createMemberFixture(connection);
    await insertWaitlistEntry(connection, { referenceId, memberId: eligibleId, joinedAt: minutesAfterFixture(22) });

    await cancelHoldOf(holderId, referenceId);

    expect((await holdOf(eligibleId, referenceId))?.source).toBe("WAITLIST");
    expect((await waitingEntry(eligibleId, referenceId))?.status).toBe("PROMOTED");
    expect(await readWaitingCount(connection, referenceId)).toBe(22);
    for (const memberId of brokeIds) {
      expect((await waitingEntry(memberId, referenceId))?.status).toBe("WAITING");
      expect(await standingOf(memberId)).toEqual({ balanceCents: 100, commitments: 0 });
    }
    await expectLedgerConsistent(connection);
    await assertWaitlistConsistent(connection);
  });

  it("posts the late fees of a candidate before checking its balance", async () => {
    const loan = await createLoanFixture(connection, clock, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    await connection.model(REFERENCE_MODEL).updateOne({ _id: referenceId }, { $set: { waitingCount: 1 } }).exec();
    await insertWaitlistEntry(connection, { referenceId, memberId: loan.memberId });
    const holderId = await createMemberFixture(connection);
    clock.advance({ days: 46 });

    await cancelHoldOf(holderId, referenceId);

    const types = (await createLedgerRepository(connection).listForMember(new Types.ObjectId(loan.memberId))).map(
      (transaction) => transaction.type,
    );
    expect(types).toContain("LATE_FEE");
    expect((await waitingEntry(loan.memberId, referenceId))?.status).toBe("WAITING");
    expect(await holdOf(loan.memberId, referenceId)).toBeNull();
    await expectLedgerConsistent(connection);
    await assertWaitlistConsistent(connection);
  });

  it("aborts the release when a candidate is refused for a reason other than limit or balance", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    await connection.model(REFERENCE_MODEL).updateOne({ _id: referenceId }, { $set: { waitingCount: 1 } }).exec();
    const holderId = await createMemberFixture(connection);
    const removedId = await createMemberFixture(connection);
    await insertWaitlistEntry(connection, { referenceId, memberId: removedId });
    await connection.model(USER_MODEL).deleteOne({ _id: removedId }).exec();
    const holder = await placeHoldFixture(connection, holderId, referenceId, clock.now());
    const outboxRowsBefore = await countOutboxRows();

    await expect(
      createCancelHold({ connection, businessClock: clock, logger: createLogger("silent") })(
        holderId,
        holder._id.toHexString(),
      ),
    ).rejects.toMatchObject({ refusal: { reason: "MEMBER_NOT_ELIGIBLE", standing: null } });

    expect((await holdOf(holderId, referenceId))?.status).toBe("HELD");
    expect(await readReference(referenceId)).toMatchObject({ committed: 1, waitingCount: 1 });
    expect(await countOutboxRows()).toBe(outboxRowsBefore);
  });

  it("promotes one waiter per free copy and leaves the others waiting", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 2 });
    await connection.model(REFERENCE_MODEL).updateOne({ _id: referenceId }, { $set: { waitingCount: 3 } }).exec();
    const waiterIds: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const memberId = await createMemberFixture(connection);
      waiterIds.push(memberId);
      await insertWaitlistEntry(connection, { referenceId, memberId, joinedAt: minutesAfterFixture(index) });
    }

    const served = await connection.transaction((session) =>
      serveFreeCopies({ connection, logger: createLogger("silent") }, session, new Types.ObjectId(referenceId), clock.now()),
    );

    expect(served).toBe(2);
    const statuses = await Promise.all(waiterIds.map(async (memberId) => (await waitingEntry(memberId, referenceId))?.status));
    expect(statuses).toEqual(["PROMOTED", "PROMOTED", "WAITING"]);
    expect(await readReference(referenceId)).toMatchObject({ committed: 2, waitingCount: 1 });
    await assertWaitlistConsistent(connection);
  });
});
