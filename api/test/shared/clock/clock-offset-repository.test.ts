import type { Connection } from "mongoose";
import { createClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

const ONE_HOUR_MS = 3_600_000;

describe("clock offset repository", () => {
  let database: TestDatabase;
  let connection: Connection;

  const storedDocumentCount = () => connection.collection("settings").countDocuments();

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(async () => {
    await connection.collection("settings").deleteMany({});
  });

  afterAll(async () => {
    await database.stop();
  });

  it("reads 0 and stores no document before the first advance", async () => {
    const repository = createClockOffsetRepository(connection);

    expect(await repository.readOffsetMs()).toBe(0);
    expect(await storedDocumentCount()).toBe(0);
  });

  it("adds each advance to the stored offset", async () => {
    const repository = createClockOffsetRepository(connection);

    expect(await repository.advanceOffsetMs(ONE_HOUR_MS)).toBe(ONE_HOUR_MS);
    expect(await repository.advanceOffsetMs(ONE_HOUR_MS)).toBe(2 * ONE_HOUR_MS);
    expect(await repository.readOffsetMs()).toBe(2 * ONE_HOUR_MS);
    expect(await storedDocumentCount()).toBe(1);
  });

  it("loses no advance under ten concurrent calls", async () => {
    const repository = createClockOffsetRepository(connection);

    await Promise.all(Array.from({ length: 10 }, () => repository.advanceOffsetMs(ONE_HOUR_MS)));

    expect(await repository.readOffsetMs()).toBe(36_000_000);
  });
});
