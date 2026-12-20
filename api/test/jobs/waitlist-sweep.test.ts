import { Types, type Connection } from "mongoose";
import { registerWaitlistSweep } from "#src/jobs/waitlist-sweep";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../support/replica-set-database";
import { insertWaitlistEntry } from "../support/waitlist-fixtures";

describe("waitlist sweep job", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await database.stop();
  });

  it("schedules the sweep every 60 seconds and runs it on each tick", async () => {
    const queue = new InMemoryJobQueue();
    const schedule = jest.spyOn(queue, "schedule");
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 0 });
    const memberId = await createMemberFixture(connection);
    await insertWaitlistEntry(connection, { referenceId, memberId });
    await connection.model(REFERENCE_MODEL).updateOne({ _id: referenceId }, { $set: { waitingCount: 1 } });

    await registerWaitlistSweep(queue, {
      connection,
      businessClock: new FakeClock(FIXTURE_NOW),
      logger: createLogger("silent"),
    });
    await queue.tick("waitlist-sweep");

    const entry = await connection
      .model<WaitlistEntryRecord>(WAITLIST_MODEL)
      .findOne({ memberId: new Types.ObjectId(memberId) })
      .lean()
      .exec();
    expect(schedule).toHaveBeenCalledWith("scheduled", "waitlist-sweep", 60_000, "waitlist-sweep");
    expect(entry?.status).toBe("PROMOTED");
  });
});
