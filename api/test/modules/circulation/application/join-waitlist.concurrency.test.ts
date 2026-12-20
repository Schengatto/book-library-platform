import { Types, type Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createJoinWaitlist, type JoinWaitlist } from "#src/modules/circulation/application/join-waitlist";
import { createPlaceHold, type PlaceHold } from "#src/modules/circulation/application/place-hold";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const RACE_ROUNDS = 10;

describe("joinWaitlist under concurrency", () => {
  let database: TestDatabase;
  let connection: Connection;
  let joinWaitlist: JoinWaitlist;
  let placeHold: PlaceHold;

  const readWaitingCount = async (referenceId: string): Promise<number> => {
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean().orFail().exec();
    return reference.waitingCount;
  };

  const countWaitingEntries = (referenceId: string): Promise<number> =>
    connection
      .model<WaitlistEntryRecord>(WAITLIST_MODEL)
      .countDocuments({ referenceId: new Types.ObjectId(referenceId), status: "WAITING" })
      .exec();

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    const businessClock = new FakeClock(FIXTURE_NOW);
    joinWaitlist = createJoinWaitlist({ connection, businessClock });
    placeHold = createPlaceHold({ connection, businessClock, logger: createLogger("silent") });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("lets the same member join twice at once as one WAITING entry and one ALREADY_WAITING", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const memberId = await createMemberFixture(connection);

    const outcomes = await Promise.allSettled([joinWaitlist(memberId, referenceId), joinWaitlist(memberId, referenceId)]);

    const refusals = outcomes.filter((outcome) => outcome.status === "rejected");
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
    expect(refusals).toHaveLength(1);
    expect(refusals[0]?.reason).toMatchObject({ code: "ALREADY_WAITING", status: 409 });
    expect(await countWaitingEntries(referenceId)).toBe(1);
    expect(await readWaitingCount(referenceId)).toBe(1);
  });

  it("keeps waitingCount equal to the WAITING entries when a join races a hold on the last free copy", async () => {
    for (let round = 0; round < RACE_ROUNDS; round += 1) {
      const referenceId = await createReferenceFixture(connection, { copies: 1 });
      const [holderId, joinerId] = await Promise.all([createMemberFixture(connection), createMemberFixture(connection)]);

      const [holdOutcome, joinOutcome] = await Promise.allSettled([
        placeHold(holderId, referenceId),
        joinWaitlist(joinerId, referenceId),
      ]);

      expect(holdOutcome.status).toBe("fulfilled");
      if (joinOutcome.status === "rejected") {
        expect(joinOutcome.reason).toMatchObject({ code: "COPY_AVAILABLE", status: 409 });
      }
      expect(await readWaitingCount(referenceId)).toBe(await countWaitingEntries(referenceId));
    }
  });
});
