import { Types, type Connection } from "mongoose";
import { recordAccountClosure } from "#src/modules/wallet/application/record-account-closure";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("recordAccountClosure", () => {
  let database: TestDatabase;
  let connection: Connection;
  const logger = createLogger("silent");

  const record = (memberId: string, forfeitedCents: number) =>
    connection.transaction((session) =>
      recordAccountClosure({ connection, logger }, session, new Types.ObjectId(memberId), forfeitedCents, FIXTURE_NOW),
    );
  const closureRows = async (memberId: string) =>
    (await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId))).filter(
      (row) => row.type === "ACCOUNT_CLOSURE",
    );

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it.each([0, -300])("writes nothing for a forfeited amount of %i", async (forfeitedCents) => {
    const memberId = await createMemberFixture(connection, { balanceCents: 0 });

    await record(memberId, forfeitedCents);

    expect(await closureRows(memberId)).toHaveLength(0);
  });

  it("refuses a second closure of the same member", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 500 });
    await record(memberId, 500);

    await expect(record(memberId, 500)).rejects.toThrow();

    const rows = await closureRows(memberId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ cause: { kind: "USER", id: memberId }, createdAt: FIXTURE_NOW });
  });
});
