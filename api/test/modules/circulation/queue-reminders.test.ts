import type { Connection, Types } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import {
  createQueueDueSoonReminders,
  createQueueOverdueReminders,
} from "#src/modules/circulation/application/queue-reminders";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { renderEmail } from "#src/modules/notifications/templates/render-email";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { insertOnLoanMembers } from "../../support/reminder-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

describe("loan reminders", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(new Date("2027-03-25T12:00:00Z"));
  const links = { appBaseUrl: "http://localhost:5173" };

  const outboxRows = (template: string) => connection.model<OutboxRecord>(OUTBOX_MODEL).find({ template }).lean();

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(async () => {
    clock.set(new Date("2027-03-25T12:00:00Z"));
    await connection.model(BORROWING_MODEL).deleteMany({});
    await connection.model(USER_MODEL).deleteMany({});
    await connection.model(OUTBOX_MODEL).deleteMany({});
  });

  afterAll(async () => {
    await database.stop();
  });

  it("writes data the due soon and overdue templates accept", async () => {
    await insertOnLoanMembers(connection, 1, "2027-03-27");
    await createQueueDueSoonReminders({ connection, businessClock: clock })();
    clock.set(new Date("2027-04-05T12:00:00Z"));
    await createQueueOverdueReminders({ connection, businessClock: clock })();

    const [dueSoon] = await outboxRows("due-soon");
    const [overdue] = await outboxRows("overdue");

    expect(renderEmail("due-soon", dueSoon?.data, links).subject).toBe("Due soon: Dune");
    expect(renderEmail("overdue", overdue?.data, links).subject).toBe("Overdue: Dune");
    expect(dueSoon).toMatchObject({ status: "PENDING", to: "reminder-0@library.test", event: "DueSoon" });
    expect(overdue).toMatchObject({ status: "PENDING", to: "reminder-0@library.test", event: "Overdue" });
  });

  it("queues the other loans and rejects with AggregateError when one loan fails", async () => {
    const [failedMemberId, healthyMemberId] = (await insertOnLoanMembers(connection, 2, "2027-03-27")) as [
      Types.ObjectId,
      Types.ObjectId,
    ];
    await connection.model(USER_MODEL).deleteOne({ _id: failedMemberId });

    const run = createQueueDueSoonReminders({ connection, businessClock: clock })();

    await expect(run).rejects.toBeInstanceOf(AggregateError);
    const loans = connection.model<BorrowingRecord>(BORROWING_MODEL);
    expect(await loans.findOne({ memberId: failedMemberId }).lean()).toMatchObject({ dueSoonQueued: false });
    expect(await loans.findOne({ memberId: healthyMemberId }).lean()).toMatchObject({ dueSoonQueued: true });
    expect(await outboxRows("due-soon")).toHaveLength(1);
  });
});
