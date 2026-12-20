import { Types, type Connection } from "mongoose";
import { createWaitlistReads } from "#src/modules/circulation/infrastructure/waitlist-reads";
import { FIXTURE_NOW, createReferenceFixture } from "../../../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { insertWaitlistEntry } from "../../../support/waitlist-fixtures";

const DAY_MS = 86_400_000;

describe("waitlist reads positionOf", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("orders the queue by joinedAt", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const joinedAts = [2, 0, 1].map((daysAgo) => new Date(FIXTURE_NOW.getTime() - daysAgo * DAY_MS));
    const entries = [];
    for (const joinedAt of joinedAts) {
      entries.push(await insertWaitlistEntry(connection, { referenceId, memberId: new Types.ObjectId().toHexString(), joinedAt }));
    }
    const reads = createWaitlistReads(connection);

    const positions = await Promise.all(entries.map((entry) => reads.positionOf(null, entry)));

    expect(positions).toEqual([1, 3, 2]);
  });

  it("breaks a tie on equal joinedAt by _id", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const ids = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
    const entries = [];
    for (const _id of [...ids].reverse()) {
      entries.push(await insertWaitlistEntry(connection, { referenceId, memberId: new Types.ObjectId().toHexString(), _id }));
    }
    const reads = createWaitlistReads(connection);

    const positions = await Promise.all(entries.map((entry) => reads.positionOf(null, entry)));

    expect(positions).toEqual([3, 2, 1]);
  });

  it("counts only WAITING entries of the same reference", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const otherReferenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const earlier = new Date(FIXTURE_NOW.getTime() - DAY_MS);
    await insertWaitlistEntry(connection, { referenceId, memberId: new Types.ObjectId().toHexString(), joinedAt: earlier, status: "LEFT" });
    await insertWaitlistEntry(connection, { referenceId: otherReferenceId, memberId: new Types.ObjectId().toHexString(), joinedAt: earlier });
    const entry = await insertWaitlistEntry(connection, { referenceId, memberId: new Types.ObjectId().toHexString() });

    expect(await createWaitlistReads(connection).positionOf(null, entry)).toBe(1);
  });
});
