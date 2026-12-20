import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { reconcileLateFees } from "#src/modules/wallet/application/reconcile-late-fees";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { createLoanFixture, findStoredBorrowing } from "../../../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("reconcileLateFees", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);
  const logger = createLogger("silent");

  const reconcile = async (borrowingId: string) => {
    const loan = await findStoredBorrowing(connection, borrowingId);
    return connection.transaction((session) => reconcileLateFees({ connection, logger }, session, loan, clock.now()));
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

  beforeEach(() => {
    clock.set(FIXTURE_NOW);
  });

  afterAll(async () => {
    await database.stop();
  });

  itWithTemporal("posts one row per late day with decreasing balanceAfterCents", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-25T12:00:00Z"));

    const outcome = await reconcile(borrowingId);

    const rows = await lateFeeRows(memberId);
    expect(outcome).toEqual({ postedDays: 3, purchased: false, lateDaysPosted: 3, lateFeesCents: 60 });
    expect(rows.map((row) => [row.idempotencyKey, row.amountCents, row.balanceAfterCents])).toEqual([
      [`late-fee:${borrowingId}:2027-03-23`, -20, 680],
      [`late-fee:${borrowingId}:2027-03-24`, -20, 660],
      [`late-fee:${borrowingId}:2027-03-25`, -20, 640],
    ]);
    expect(rows[0]?.cause).toEqual({ kind: "BORROWING", id: borrowingId, day: "2027-03-23" });
    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ lateDaysPosted: 3, lateFeesCents: 60 });
    expect(await findMember(memberId)).toMatchObject({ balanceCents: 640 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("posts nothing on a second call, not even with a stale loan", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-24T12:00:00Z"));
    const staleLoan = await findStoredBorrowing(connection, borrowingId);
    await reconcile(borrowingId);

    const second = await reconcile(borrowingId);
    const stale = await connection.transaction((session) =>
      reconcileLateFees({ connection, logger }, session, staleLoan, clock.now()),
    );

    expect(second.postedDays).toBe(0);
    expect(stale.postedDays).toBe(0);
    expect(await lateFeeRows(memberId)).toHaveLength(2);
    expect(await findMember(memberId)).toMatchObject({ balanceCents: 660 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("catches up the days missed between two runs", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-24T12:00:00Z"));
    await reconcile(borrowingId);
    clock.set(new Date("2027-03-27T12:00:00Z"));

    const outcome = await reconcile(borrowingId);

    const rows = await lateFeeRows(memberId);
    expect(outcome).toMatchObject({ postedDays: 3, lateDaysPosted: 5, lateFeesCents: 100 });
    expect(rows.map((row) => row.cause.day)).toEqual([
      "2027-03-23",
      "2027-03-24",
      "2027-03-25",
      "2027-03-26",
      "2027-03-27",
    ]);
    expect(rows.at(-1)?.balanceAfterCents).toBe(600);
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("caps the last fee at the price and purchases the loan", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock, { retailPriceCents: 110 });
    clock.set(new Date("2028-03-01T12:00:00Z"));

    const outcome = await reconcile(borrowingId);

    const rows = await lateFeeRows(memberId);
    expect(outcome).toEqual({ postedDays: 6, purchased: true, lateDaysPosted: 6, lateFeesCents: 110 });
    expect(rows.map((row) => row.amountCents)).toEqual([-20, -20, -20, -20, -20, -10]);
    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ status: "PURCHASED", active: false });
    expect(await findMember(memberId)).toMatchObject({ balanceCents: 590 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("lets the balance go below zero", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock, { balanceCents: 300 });
    clock.set(new Date("2027-03-25T12:00:00Z"));

    await reconcile(borrowingId);

    expect(await findMember(memberId)).toMatchObject({ balanceCents: -60 });
    expect((await lateFeeRows(memberId)).at(-1)?.balanceAfterCents).toBe(-60);
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("posts nothing before the due date", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-22T21:00:00Z"));

    const outcome = await reconcile(borrowingId);

    expect(outcome).toEqual({ postedDays: 0, purchased: false, lateDaysPosted: 0, lateFeesCents: 0 });
    expect(await lateFeeRows(memberId)).toHaveLength(0);
  });

  itWithTemporal("ignores a loan that is not on loan", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-25T12:00:00Z"));
    await connection.transaction(async (session) => {
      const loan = await findStoredBorrowing(connection, borrowingId);
      const outcome = await reconcileLateFees({ connection, logger }, session, { ...loan, status: "RETURNED" }, clock.now());
      expect(outcome.postedDays).toBe(0);
    });

    expect(await lateFeeRows(memberId)).toHaveLength(0);
  });
});
