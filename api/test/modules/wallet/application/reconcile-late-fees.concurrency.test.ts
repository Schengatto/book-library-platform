import { Types, type Connection } from "mongoose";
import { createLateFeeJobs, type LateFeeJobs } from "#src/jobs/late-fee-job";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { createPlaceHold, type PlaceHold } from "#src/modules/circulation/application/place-hold";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createReferenceFixture } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { createLoanFixture, findStoredBorrowing } from "../../../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("reconcileLateFees under concurrency", () => {
  let database: TestDatabase;
  let connection: Connection;
  let placeHold: PlaceHold;
  let jobs: LateFeeJobs;
  const clock = new FakeClock(FIXTURE_NOW);
  const logger = createLogger("silent");

  const rowsOfType = async (memberId: string, type: string) => {
    const rows = await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId));
    return rows.filter((row) => row.type === type);
  };

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    placeHold = createPlaceHold({ connection, businessClock: clock, logger });
    jobs = createLateFeeJobs({ connection, businessClock: clock, logger });
  }, 120_000);

  beforeEach(() => {
    clock.set(FIXTURE_NOW);
  });

  afterAll(async () => {
    await database.stop();
  });

  itWithTemporal("posts each late day once when the job and placeHold run on the same member together", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock, { balanceCents: 2000 });
    const otherReferenceId = await createReferenceFixture(connection);
    clock.set(new Date("2027-03-24T12:00:00Z"));

    const outcomes = await Promise.allSettled([jobs.reconcileOverdueLoans(), placeHold(memberId, otherReferenceId)]);

    expect(outcomes.map((outcome) => outcome.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(await rowsOfType(memberId, "LATE_FEE")).toHaveLength(2);
    expect(await rowsOfType(memberId, "HOLD_FEE")).toHaveLength(2);
    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ lateDaysPosted: 2, lateFeesCents: 40 });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({
      balanceCents: 1360,
      commitments: 2,
    });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("posts each late day once when two job runs reconcile the same loan together", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock, { balanceCents: 2000 });
    clock.set(new Date("2027-03-25T12:00:00Z"));

    const outcomes = await Promise.allSettled([
      jobs.reconcileOverdueLoans(),
      jobs.reconcileOverdueLoans(),
      jobs.reconcileOverdueLoans(),
    ]);

    expect(outcomes.every((outcome) => outcome.status === "fulfilled")).toBe(true);
    expect(await rowsOfType(memberId, "LATE_FEE")).toHaveLength(3);
    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ lateDaysPosted: 3, lateFeesCents: 60 });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 1640 });
    await expectLedgerConsistent(connection);
  });
});
