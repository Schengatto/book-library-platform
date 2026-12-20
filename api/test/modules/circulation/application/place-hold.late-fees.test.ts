import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { createPlaceHold } from "#src/modules/circulation/application/place-hold";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createReferenceFixture } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { createLoanFixture } from "../../../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("placeHold with late fees", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const placeHold = (memberId: string, referenceId: string) =>
    createPlaceHold({ connection, businessClock: clock, logger: createLogger("silent") })(memberId, referenceId);

  const feeTypes = async (memberId: string) => {
    const rows = await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId));
    return rows.map((row) => row.type).sort();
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

  itWithTemporal("posts the late days before checking the balance and charges the hold fee on the real balance", async () => {
    const { memberId } = await createLoanFixture(connection, clock, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection);
    clock.set(new Date("2027-03-24T12:00:00Z"));

    await placeHold(memberId, referenceId);

    expect(await feeTypes(memberId)).toEqual(["HOLD_FEE", "HOLD_FEE", "LATE_FEE", "LATE_FEE", "TOP_UP"]);
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 360 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("refuses with BALANCE_TOO_LOW when one late day takes the balance under the hold fee", async () => {
    const { memberId } = await createLoanFixture(connection, clock, { balanceCents: 600 });
    const referenceId = await createReferenceFixture(connection);
    clock.set(new Date("2027-03-23T12:00:00Z"));

    await expect(placeHold(memberId, referenceId)).rejects.toMatchObject({ code: "BALANCE_TOO_LOW", status: 409 });

    await expectLedgerConsistent(connection);
  });
});
