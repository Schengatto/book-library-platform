import type { Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import {
  createQueueDueSoonReminders,
  REMINDER_BATCH_SIZE,
} from "#src/modules/circulation/application/queue-reminders";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { insertOnLoanMembers } from "../../support/reminder-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

const LOAN_COUNT = REMINDER_BATCH_SIZE + 50;

describe("loan reminders concurrency", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(new Date("2027-03-25T12:00:00Z"));

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(async () => {
    await connection.model(BORROWING_MODEL).deleteMany({});
    await connection.model(USER_MODEL).deleteMany({});
    await connection.model(OUTBOX_MODEL).deleteMany({});
  });

  afterAll(async () => {
    await database.stop();
  });

  it("writes one row per loan when two runs overlap on more loans than one batch", async () => {
    await insertOnLoanMembers(connection, LOAN_COUNT, "2027-03-27");
    const queueDueSoon = createQueueDueSoonReminders({ connection, businessClock: clock });

    const queuedCounts = await Promise.all([queueDueSoon(), queueDueSoon()]);

    expect(queuedCounts[0] + queuedCounts[1]).toBe(LOAN_COUNT);
    expect(await connection.model(OUTBOX_MODEL).countDocuments({ template: "due-soon" })).toBe(LOAN_COUNT);
    expect(await connection.model<BorrowingRecord>(BORROWING_MODEL).countDocuments({ dueSoonQueued: false })).toBe(0);
  }, 60_000);
});
