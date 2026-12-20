import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { createRecordReturn } from "#src/modules/circulation/application/record-return";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { createLoanFixture, findStoredBorrowing } from "../../../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("recordReturn with late fees", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const giveBack = (borrowingId: string) =>
    createRecordReturn({ connection, businessClock: clock, logger: createLogger("silent") })(borrowingId);

  const lateFeeAmounts = async (memberId: string) => {
    const rows = await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId));
    return rows.filter((row) => row.type === "LATE_FEE").map((row) => row.amountCents);
  };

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

  itWithTemporal("posts the missing late days, frees the copy and answers the real late fees", async () => {
    const { memberId, referenceId, borrowingId } = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-24T12:00:00Z"));

    const view = await giveBack(borrowingId);

    expect(view).toMatchObject({ status: "RETURNED", lateFeesCents: 40 });
    expect(await lateFeeAmounts(memberId)).toEqual([-20, -20]);
    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({
      status: "RETURNED",
      active: false,
      lateDaysPosted: 2,
      lateFeesCents: 40,
    });
    expect(await connection.model(REFERENCE_MODEL).findById(referenceId).lean()).toMatchObject({ committed: 0, copies: 2 });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 660, commitments: 0 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("answers LOAN_PURCHASED on the purchase day and keeps the purchase", async () => {
    const { memberId, referenceId, borrowingId } = await createLoanFixture(connection, clock, { retailPriceCents: 110 });
    clock.set(new Date("2027-03-28T12:00:00Z"));

    await expect(giveBack(borrowingId)).rejects.toMatchObject({ code: "LOAN_PURCHASED", status: 409 });

    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({ status: "PURCHASED", lateFeesCents: 110 });
    expect(await lateFeeAmounts(memberId)).toEqual([-20, -20, -20, -20, -20, -10]);
    expect(await connection.model(REFERENCE_MODEL).findById(referenceId).lean()).toMatchObject({ copies: 1, committed: 0 });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ commitments: 0, balanceCents: 590 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("answers LOAN_PURCHASED again after the purchase without posting anything", async () => {
    const { memberId, borrowingId } = await createLoanFixture(connection, clock, { retailPriceCents: 110 });
    clock.set(new Date("2027-03-28T12:00:00Z"));
    await expect(giveBack(borrowingId)).rejects.toMatchObject({ code: "LOAN_PURCHASED" });

    await expect(giveBack(borrowingId)).rejects.toMatchObject({ code: "LOAN_PURCHASED" });

    expect(await lateFeeAmounts(memberId)).toHaveLength(6);
    await expectLedgerConsistent(connection);
  });
});
