import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { reconcileMemberLateFees } from "#src/modules/wallet/application/reconcile-member-late-fees";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { createLoanFixture, findStoredBorrowing } from "../../../support/loan-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("reconcileMemberLateFees", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const reconcileMember = (memberId: string) =>
    connection.transaction((session) =>
      reconcileMemberLateFees({ connection, logger: createLogger("silent") }, session, new Types.ObjectId(memberId), clock.now()),
    );

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  itWithTemporal("posts the late days of every overdue loan of the member and of nobody else", async () => {
    clock.set(FIXTURE_NOW);
    const memberId = await createMemberFixture(connection, { balanceCents: 2000 });
    const first = await createLoanFixture(connection, clock, { memberId });
    clock.advance({ days: 5 });
    const second = await createLoanFixture(connection, clock, { memberId });
    const other = await createLoanFixture(connection, clock);
    clock.set(new Date("2027-03-25T12:00:00Z"));

    await reconcileMember(memberId);

    expect(await findStoredBorrowing(connection, first.borrowingId)).toMatchObject({ lateDaysPosted: 3, lateFeesCents: 60 });
    expect(await findStoredBorrowing(connection, second.borrowingId)).toMatchObject({ lateDaysPosted: 0, lateFeesCents: 0 });
    expect(await findStoredBorrowing(connection, other.borrowingId)).toMatchObject({ lateDaysPosted: 0 });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 2000 - 600 - 60 });
    await expectLedgerConsistent(connection);
  });

  itWithTemporal("posts the days of two overdue loans in one run", async () => {
    clock.set(FIXTURE_NOW);
    const memberId = await createMemberFixture(connection, { balanceCents: 2000 });
    const first = await createLoanFixture(connection, clock, { memberId });
    const second = await createLoanFixture(connection, clock, { memberId });
    clock.set(new Date("2027-03-24T12:00:00Z"));

    await reconcileMember(memberId);

    expect(await findStoredBorrowing(connection, first.borrowingId)).toMatchObject({ lateFeesCents: 40 });
    expect(await findStoredBorrowing(connection, second.borrowingId)).toMatchObject({ lateFeesCents: 40 });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 2000 - 600 - 80 });
    await expectLedgerConsistent(connection);
  });
});
