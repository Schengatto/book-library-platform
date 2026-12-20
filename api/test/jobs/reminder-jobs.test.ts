import { Types, type Connection } from "mongoose";
import { registerReminderJobs } from "#src/jobs/reminder-jobs";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { insertBorrowingRows } from "../support/borrowing-fixtures";
import { createMemberFixture } from "../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../support/replica-set-database";

describe("reminder jobs", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("schedules both reminders every five minutes and queues them on each tick", async () => {
    const queue = new InMemoryJobQueue();
    const schedule = jest.spyOn(queue, "schedule");
    const memberId = await createMemberFixture(connection);
    await insertBorrowingRows(connection, [
      { memberId: new Types.ObjectId(memberId), referenceId: new Types.ObjectId(), status: "ON_LOAN", dueDate: "2027-03-20" },
    ]);

    await registerReminderJobs(queue, { connection, businessClock: new FakeClock(new Date("2027-03-19T12:00:00Z")) });
    await queue.tick("due-soon-reminders");
    await queue.tick("overdue-reminders");

    expect(schedule).toHaveBeenCalledWith("scheduled", "due-soon-reminders", 300_000, "queue-due-soon-reminders");
    expect(schedule).toHaveBeenCalledWith("scheduled", "overdue-reminders", 300_000, "queue-overdue-reminders");
    const rows = await connection.model<OutboxRecord>(OUTBOX_MODEL).find({ userId: memberId }).lean();
    expect(rows.map((row) => row.template)).toEqual(["due-soon"]);
  });
});
