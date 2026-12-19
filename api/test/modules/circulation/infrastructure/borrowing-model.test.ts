import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Types, type Connection } from "mongoose";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { isDuplicateKeyError } from "#src/shared/db/duplicate-key";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

describe("borrowing model", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  beforeEach(async () => {
    await connection.model(BORROWING_MODEL).deleteMany({});
  });

  const buildBorrowing = (memberId: Types.ObjectId, referenceId: Types.ObjectId, overrides: Partial<BorrowingRecord> = {}) => ({
    memberId,
    referenceId,
    isbn: "9780000000001",
    title: "Dune",
    author: "Frank Herbert",
    status: "HELD" as const,
    active: true,
    source: "ONLINE" as const,
    heldAt: new Date("2027-03-10T10:00:00Z"),
    holdExpiresAt: new Date("2027-03-12T10:00:00Z"),
    ...overrides,
  });

  it("applies the defaults of a fresh hold", async () => {
    const created = await connection.model(BORROWING_MODEL).create(buildBorrowing(new Types.ObjectId(), new Types.ObjectId()));

    expect(created.toObject()).toMatchObject({
      pickedUpAt: null,
      dueDate: null,
      closedAt: null,
      retailPriceCents: null,
      purchaseDay: null,
      lateDaysPosted: 0,
      lateFeesCents: 0,
      dueSoonQueued: false,
      overdueQueued: false,
    });
  });

  it("refuses a second active borrowing of the same reference by the same member", async () => {
    const memberId = new Types.ObjectId();
    const referenceId = new Types.ObjectId();
    await connection.model(BORROWING_MODEL).create(buildBorrowing(memberId, referenceId));

    const failure: unknown = await connection
      .model(BORROWING_MODEL)
      .create(buildBorrowing(memberId, referenceId))
      .catch((error: unknown) => error);

    expect(isDuplicateKeyError(failure)).toBe(true);
  });

  it("allows a new active borrowing after the previous one closed", async () => {
    const memberId = new Types.ObjectId();
    const referenceId = new Types.ObjectId();
    await connection.model(BORROWING_MODEL).create(buildBorrowing(memberId, referenceId, { status: "RETURNED", active: false }));

    await connection.model(BORROWING_MODEL).create(buildBorrowing(memberId, referenceId));

    expect(await connection.model(BORROWING_MODEL).countDocuments({ memberId })).toBe(2);
  });

  it("allows the same reference to two different members", async () => {
    const referenceId = new Types.ObjectId();
    await connection.model(BORROWING_MODEL).create(buildBorrowing(new Types.ObjectId(), referenceId));

    await connection.model(BORROWING_MODEL).create(buildBorrowing(new Types.ObjectId(), referenceId));

    expect(await connection.model(BORROWING_MODEL).countDocuments({ referenceId })).toBe(2);
  });
});
