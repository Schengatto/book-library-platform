import { Types, type Connection } from "mongoose";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { leaveAllWaitlists } from "#src/modules/circulation/application/leave-all-waitlists";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { insertWaitlistEntry, readWaitingCount } from "../../../support/waitlist-fixtures";

describe("leaveAllWaitlists", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("does nothing for a member who waits nowhere", async () => {
    const memberId = await createMemberFixture(connection);
    const referenceId = await createReferenceFixture(connection);
    await connection.model(REFERENCE_MODEL).updateOne({ _id: referenceId }, { $set: { waitingCount: 1 } }).exec();
    await insertWaitlistEntry(connection, { referenceId, memberId, status: "PROMOTED", closedAt: FIXTURE_NOW });

    const left = await connection.transaction((session) =>
      leaveAllWaitlists(connection, session, new Types.ObjectId(memberId), FIXTURE_NOW),
    );

    expect(left).toBe(0);
    expect(await readWaitingCount(connection, referenceId)).toBe(1);
  });
});
