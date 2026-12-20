import { Types, type Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createCancelHold } from "#src/modules/circulation/application/cancel-hold";
import { createJoinWaitlist } from "#src/modules/circulation/application/join-waitlist";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { assertWaitlistConsistent } from "../../../support/waitlist-check";

const RACE_ROUNDS = 20;

describe("joining a waitlist while the last copy is released", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  const readReference = (referenceId: string): Promise<ReferenceRecord> =>
    connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean().orFail().exec();

  const activeHoldOf = (memberId: string, referenceId: string): Promise<BorrowingRecord | null> =>
    connection
      .model<BorrowingRecord>(BORROWING_MODEL)
      .findOne({ memberId: new Types.ObjectId(memberId), referenceId: new Types.ObjectId(referenceId), active: true })
      .lean()
      .exec();

  it("keeps the waitlist and ledger invariants under any interleaving of a release and a join", async () => {
    const clock = new FakeClock(FIXTURE_NOW);
    const logger = createLogger("silent");
    const cancelHold = createCancelHold({ connection, businessClock: clock, logger });
    const joinWaitlist = createJoinWaitlist({ connection, businessClock: clock });

    const branchCounts = { joinRefused: 0, joinPromoted: 0 };

    for (let round = 0; round < RACE_ROUNDS; round += 1) {
      const referenceId = await createReferenceFixture(connection, { copies: 1 });
      const holderId = await createMemberFixture(connection);
      const joinerId = await createMemberFixture(connection);
      const holder = await placeHoldFixture(connection, holderId, referenceId, clock.now());

      const [cancelOutcome, joinOutcome] = await Promise.allSettled([
        cancelHold(holderId, holder._id.toHexString()),
        joinWaitlist(joinerId, referenceId),
      ]);

      expect(cancelOutcome.status).toBe("fulfilled");
      const reference = await readReference(referenceId);
      if (joinOutcome.status === "rejected") {
        branchCounts.joinRefused += 1;
        expect(joinOutcome.reason).toMatchObject({ code: "COPY_AVAILABLE", status: 409 });
        expect(reference.committed).toBe(0);
        expect(reference.waitingCount).toBe(0);
      } else {
        branchCounts.joinPromoted += 1;
        const promoted = await activeHoldOf(joinerId, referenceId);
        expect(promoted).toMatchObject({ status: "HELD", source: "WAITLIST" });
        expect(reference.committed).toBe(1);
      }
      await assertWaitlistConsistent(connection);
      await expectLedgerConsistent(connection);
    }
    expect(branchCounts.joinRefused + branchCounts.joinPromoted).toBe(RACE_ROUNDS);
  }, 120_000);
});
