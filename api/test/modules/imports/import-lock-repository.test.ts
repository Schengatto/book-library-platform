import { Types } from "mongoose";
import { createImportLockRepository, type ImportLockRepository } from "#src/modules/imports/import-lock-repository";
import { IMPORT_LOCK_LEASE_MS } from "#src/modules/imports/import-lock-model";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

const NOW = new Date("2026-12-21T10:00:00Z");

describe("import lock repository", () => {
  let database: TestDatabase;
  let locks: ImportLockRepository;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    locks = createImportLockRepository(database.connection);
  }, 120_000);

  afterEach(async () => {
    await database.connection.collection("importLocks").deleteMany({});
  });

  afterAll(async () => {
    await database.stop();
  });

  it("lets exactly one of two concurrent acquisitions win", async () => {
    const firstRun = new Types.ObjectId();
    const secondRun = new Types.ObjectId();

    const results = await Promise.all([locks.acquire(firstRun, NOW), locks.acquire(secondRun, NOW)]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await locks.findHolderRunId()).toEqual(results[0] ? firstRun : secondRun);
  });

  it("refuses a second acquisition while the lease is held and accepts it when it is over", async () => {
    await locks.acquire(new Types.ObjectId(), NOW);

    const duringLease = await locks.acquire(new Types.ObjectId(), new Date(NOW.getTime() + IMPORT_LOCK_LEASE_MS - 1));
    const afterLease = await locks.acquire(new Types.ObjectId(), new Date(NOW.getTime() + IMPORT_LOCK_LEASE_MS + 1));

    expect([duringLease, afterLease]).toEqual([false, true]);
  });

  it("renews the lease of the holder only", async () => {
    const holder = new Types.ObjectId();
    await locks.acquire(holder, NOW);
    const later = new Date(NOW.getTime() + 60_000);

    const renewedByForeign = await locks.renew(new Types.ObjectId(), later);
    const renewedByHolder = await locks.renew(holder, later);
    const stillHeldJustBeforeNewEnd = await locks.acquire(new Types.ObjectId(), new Date(later.getTime() + IMPORT_LOCK_LEASE_MS - 1));

    expect([renewedByForeign, renewedByHolder, stillHeldJustBeforeNewEnd]).toEqual([false, true, false]);
  });

  it("releases only the lock held by the given run", async () => {
    const holder = new Types.ObjectId();
    await locks.acquire(holder, NOW);

    await locks.release(new Types.ObjectId());
    const afterForeignRelease = await locks.findHolderRunId();
    await locks.release(holder);

    expect([afterForeignRelease, await locks.findHolderRunId()]).toEqual([holder, null]);
  });
});
