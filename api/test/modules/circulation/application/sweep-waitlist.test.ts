import { Types, type Connection } from "mongoose";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { createSweepWaitlist } from "#src/modules/circulation/application/sweep-waitlist";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { REFERENCES_TO_SERVE_FILTER } from "#src/modules/circulation/infrastructure/references-to-serve";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { insertWaitlistEntry } from "../../../support/waitlist-fixtures";

describe("sweepWaitlist", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);
  const logger = createLogger("silent");
  const sweepWaitlist = () => createSweepWaitlist({ connection, businessClock: clock, logger })();

  const referenceWithWaiter = async (committed: number): Promise<{ referenceId: string; memberId: string }> => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed });
    const memberId = await createMemberFixture(connection);
    await insertWaitlistEntry(connection, { referenceId, memberId });
    await connection.model(REFERENCE_MODEL).updateOne({ _id: referenceId }, { $set: { waitingCount: 1 } });
    return { referenceId, memberId };
  };

  const entryStatusOf = async (memberId: string): Promise<string | undefined> => {
    const entry = await connection
      .model<WaitlistEntryRecord>(WAITLIST_MODEL)
      .findOne({ memberId: new Types.ObjectId(memberId) })
      .lean()
      .exec();
    return entry?.status;
  };

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(async () => {
    await connection.model(REFERENCE_MODEL).deleteMany({});
    await connection.model(WAITLIST_MODEL).deleteMany({});
    await connection.model(BORROWING_MODEL).deleteMany({});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await database.stop();
  });

  it("serves only the references that have waiters and a free copy", async () => {
    const served = await referenceWithWaiter(0);
    const noFreeCopy = await referenceWithWaiter(1);
    const noWaiters = await createReferenceFixture(connection, { copies: 1, committed: 0 });

    const result = await sweepWaitlist();

    expect(result).toBe(1);
    expect(await entryStatusOf(served.memberId)).toBe("PROMOTED");
    expect(await entryStatusOf(noFreeCopy.memberId)).toBe("WAITING");
    expect(await connection.model(BORROWING_MODEL).countDocuments({ referenceId: noWaiters })).toBe(0);
  });

  it("reads the references through the partial waiting index", async () => {
    await referenceWithWaiter(0);

    const explained = await connection.model(REFERENCE_MODEL).find(REFERENCES_TO_SERVE_FILTER).explain("queryPlanner");

    expect(JSON.stringify(explained)).toContain("waitingCount_1");
  });

  it("logs the failing reference, serves the next one and reports the failure at the end", async () => {
    const failing = await referenceWithWaiter(0);
    const next = await referenceWithWaiter(0);
    const error = jest.spyOn(logger, "error");
    jest.spyOn(connection, "transaction").mockRejectedValueOnce(new Error("boom"));

    await expect(sweepWaitlist()).rejects.toThrow(AggregateError);

    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ referenceId: failing.referenceId }),
      expect.any(String),
    );
    expect(await entryStatusOf(failing.memberId)).toBe("WAITING");
    expect(await entryStatusOf(next.memberId)).toBe("PROMOTED");
  });

  it("serves nobody on a second run right after the first", async () => {
    await referenceWithWaiter(0);

    await sweepWaitlist();

    expect(await sweepWaitlist()).toBe(0);
  });
});
