import { Types, type Connection } from "mongoose";
import { LATE_FEE_BATCH_SIZE, createLateFeeJobs } from "#src/jobs/late-fee-job";
import { registerWalletJobs } from "#src/jobs/wallet-jobs";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { insertBorrowingRows } from "../support/borrowing-fixtures";
import { FIXTURE_NOW, createMemberFixture } from "../support/circulation-fixtures";
import { expectLedgerConsistent } from "../support/ledger-check";
import { createLoanFixture, findStoredBorrowing } from "../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../support/replica-set-database";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("wallet jobs", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);
  const logger = createLogger("silent");

  const registeredQueue = async () => {
    const queue = new InMemoryJobQueue();
    await registerWalletJobs(queue, { connection, businessClock: clock, logger });
    return queue;
  };

  const lateFeeRows = async (memberId: string) => {
    const rows = await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId));
    return rows.filter((row) => row.type === "LATE_FEE");
  };

  const findMember = (memberId: string) => connection.model(USER_MODEL).findById(memberId).lean().orFail().exec();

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

  it("registers both schedulers every 5 minutes on the scheduled queue", async () => {
    const queue = new InMemoryJobQueue();
    const schedule = jest.spyOn(queue, "schedule");

    await registerWalletJobs(queue, { connection, businessClock: clock, logger });

    expect(schedule).toHaveBeenCalledWith("scheduled", "late-fees", 300_000, "reconcile-late-fees");
    expect(schedule).toHaveBeenCalledWith("scheduled", "purchase", 300_000, "purchase-loans");
  });

  itWithTemporal("late-fees tick posts the late days once and a second tick posts nothing", async () => {
    const queue = await registeredQueue();
    const info = jest.spyOn(logger, "info");
    const { memberId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-24T12:00:00Z"));

    await queue.tick("late-fees");
    await queue.tick("late-fees");

    expect(info).toHaveBeenNthCalledWith(
      1,
      { job: "reconcile-late-fees", today: "2027-03-24", loans: 1, postedDays: 2, purchasedLoans: 0, failures: 0 },
      "late fee job finished",
    );
    expect(info).toHaveBeenNthCalledWith(
      2,
      { job: "reconcile-late-fees", today: "2027-03-24", loans: 0, postedDays: 0, purchasedLoans: 0, failures: 0 },
      "late fee job finished",
    );
    info.mockRestore();
    expect(await lateFeeRows(memberId)).toHaveLength(2);
    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ lateDaysPosted: 2, lateFeesCents: 40 });
    expect(await findMember(memberId)).toMatchObject({ balanceCents: 660 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("purchase tick leaves the loan purchased and reports it in the run summary", async () => {
    const queue = await registeredQueue();
    const info = jest.spyOn(logger, "info");
    const { borrowingId } = await createLoanFixture(connection, clock, { retailPriceCents: 110, copies: 4 });
    clock.set(new Date("2027-03-28T12:00:00Z"));

    await queue.tick("purchase");

    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ status: "PURCHASED" });
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ job: "purchase-loans", purchasedLoans: 1 }), expect.any(String));
    info.mockRestore();
  });

  itWithTemporal("keeps posting the other loans and rejects with AggregateError when one loan fails", async () => {
    const failedLoan = await createLoanFixture(connection, clock);
    const postedLoan = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-24T12:00:00Z"));
    const failure = new Error("transaction aborted");
    const transaction = jest.spyOn(connection, "transaction").mockRejectedValueOnce(failure);

    const run = createLateFeeJobs({ connection, businessClock: clock, logger }).reconcileOverdueLoans();

    await expect(run).rejects.toBeInstanceOf(AggregateError);
    await expect(run).rejects.toMatchObject({ errors: [failure] });
    transaction.mockRestore();
    expect(await findStoredBorrowing(connection, failedLoan.borrowingId)).toMatchObject({ lateDaysPosted: 0 });
    expect(await findStoredBorrowing(connection, postedLoan.borrowingId)).toMatchObject({ lateDaysPosted: 2 });
    expect(await lateFeeRows(postedLoan.memberId)).toHaveLength(2);
  });

  itWithTemporal("leaves loans that are not late yet alone", async () => {
    const queue = await registeredQueue();
    const { memberId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-22T12:00:00Z"));

    await queue.tick("late-fees");
    await queue.tick("purchase");

    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ status: "ON_LOAN", lateDaysPosted: 0 });
    expect(await lateFeeRows(memberId)).toHaveLength(0);
  });

  itWithTemporal("reads more than one batch of overdue loans", async () => {
    const memberId = new Types.ObjectId(await createMemberFixture(connection, { balanceCents: 0 }));
    const loanCount = LATE_FEE_BATCH_SIZE + 1;
    await insertBorrowingRows(
      connection,
      Array.from({ length: loanCount }, () => ({
        memberId,
        referenceId: new Types.ObjectId(),
        status: "ON_LOAN" as const,
        pickedUpAt: FIXTURE_NOW,
        dueDate: "2027-03-10",
        retailPriceCents: 2000,
        purchaseDay: "2027-06-18",
      })),
    );
    clock.set(new Date("2027-03-12T12:00:00Z"));

    const result = await createLateFeeJobs({ connection, businessClock: clock, logger }).reconcileOverdueLoans();

    expect(result).toEqual({ loans: loanCount, postedDays: loanCount * 2, purchasedLoans: 0 });
    expect(await lateFeeRows(memberId.toHexString())).toHaveLength(loanCount * 2);
    expect(await findMember(memberId.toHexString())).toMatchObject({ balanceCents: -loanCount * 40 });
    await expectLedgerConsistent(connection);
  }, 120_000);
});
