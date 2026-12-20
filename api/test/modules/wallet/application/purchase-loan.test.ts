import type { Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { purchaseLoan } from "#src/modules/wallet/application/purchase-loan";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW } from "../../../support/circulation-fixtures";
import { createLoanFixture, findStoredBorrowing } from "../../../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("purchaseLoan", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);
  const logger = createLogger("silent");
  const purchasedAt = new Date("2027-06-01T10:00:00Z");

  const purchase = async (borrowingId: string) => {
    const loan = await findStoredBorrowing(connection, borrowingId);
    await connection.transaction((session) => purchaseLoan({ connection, logger }, session, loan, purchasedAt));
  };

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  itWithTemporal("closes the loan, takes the copy out of the stock and releases the commitment", async () => {
    const infoLog = jest.spyOn(logger, "info");
    const { memberId, referenceId, borrowingId } = await createLoanFixture(connection, clock, { copies: 4 });

    await purchase(borrowingId);

    expect(await findStoredBorrowing(connection, borrowingId)).toMatchObject({
      status: "PURCHASED",
      active: false,
      closedAt: purchasedAt,
    });
    expect(await connection.model(REFERENCE_MODEL).findById(referenceId).lean()).toMatchObject({
      copies: 3,
      committed: 0,
    });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ commitments: 0 });
    expect(infoLog).toHaveBeenCalledWith({ borrowingId }, "LoanPurchased");
  });

  itWithTemporal("refuses a loan that is not on loan anymore", async () => {
    const { borrowingId } = await createLoanFixture(connection, clock);
    await purchase(borrowingId);

    await expect(purchase(borrowingId)).rejects.toThrow("not on loan");
  });
});
