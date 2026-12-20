import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { cancelReferenceWaitlist } from "#src/modules/circulation/application/cancel-reference-waitlist";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { insertWaitlistEntry } from "../../../support/waitlist-fixtures";

describe("cancelReferenceWaitlist", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  const cancel = (referenceId: string): Promise<number> =>
    connection.transaction((session) =>
      cancelReferenceWaitlist(connection, session, new Types.ObjectId(referenceId), FIXTURE_NOW),
    );

  const entryOf = (entryId: Types.ObjectId) =>
    connection.model<WaitlistEntryRecord>(WAITLIST_MODEL).findById(entryId).lean().orFail().exec();

  const outboxRowsOf = (entryId: Types.ObjectId) =>
    connection
      .model<OutboxRecord>(OUTBOX_MODEL)
      .find({ eventKey: `waitlist-cancelled:${entryId.toHexString()}` })
      .lean()
      .exec();

  it("leaves a closed entry untouched and writes no row for it", async () => {
    const referenceId = await createReferenceFixture(connection);
    const memberId = await createMemberFixture(connection);
    const closedAt = new Date(FIXTURE_NOW.getTime() - 3_600_000);
    const left = await insertWaitlistEntry(connection, { referenceId, memberId, status: "LEFT", closedAt });

    const cancelled = await cancel(referenceId);

    expect(cancelled).toBe(0);
    expect(await entryOf(left._id)).toMatchObject({ status: "LEFT", closedAt });
    expect(await outboxRowsOf(left._id)).toHaveLength(0);
  });

  it("cancels the entry of a deleted member without writing a row", async () => {
    const referenceId = await createReferenceFixture(connection);
    const memberId = await createMemberFixture(connection);
    await connection.model(USER_MODEL).updateOne({ _id: memberId }, { $set: { email: null } });
    const entry = await insertWaitlistEntry(connection, { referenceId, memberId });

    const cancelled = await cancel(referenceId);

    expect(cancelled).toBe(1);
    expect((await entryOf(entry._id)).status).toBe("CANCELLED");
    expect(await outboxRowsOf(entry._id)).toHaveLength(0);
  });

  it("does not touch the entries of another reference", async () => {
    const referenceId = await createReferenceFixture(connection);
    const otherReferenceId = await createReferenceFixture(connection);
    const memberId = await createMemberFixture(connection);
    const other = await insertWaitlistEntry(connection, { referenceId: otherReferenceId, memberId });

    await cancel(referenceId);

    expect((await entryOf(other._id)).status).toBe("WAITING");
  });
});
