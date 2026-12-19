import { resolve } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { upsertLibrarian } from "#src/modules/auth/upsert-librarian";
import { importReferences } from "#src/modules/catalogue/import/import-references";
import { readCsvRows } from "#src/modules/catalogue/import/read-csv";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";

const SAMPLE_CSV_PATH = resolve(__dirname, "../../resources/books_sample.csv");
const IMPORTED_AT = new Date("2026-01-01T00:00:00Z");
const CREDENTIALS = { email: "Librarian@Library.local", password: "change-me" };

describe("seed", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  const logger = createLogger("silent");

  const runSeed = async () => {
    const summary = await importReferences(connection, readCsvRows(SAMPLE_CSV_PATH), logger, IMPORTED_AT);
    await upsertLibrarian(connection, CREDENTIALS, IMPORTED_AT);
    return summary;
  };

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

  it("imports the sample file and creates one librarian", async () => {
    const summary = await runSeed();

    expect(summary).toEqual({ inserted: 9998, existing: 1, skipped: 1 });
    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(9998);
    expect(await connection.model(USER_MODEL).countDocuments({ role: "LIBRARIAN", email: "librarian@library.local" })).toBe(1);
  }, 120_000);

  it("keeps a librarian edit on the second run", async () => {
    const references = connection.model(REFERENCE_MODEL);
    const edited = await references.findOneAndUpdate({}, { title: "Edited by the librarian" });

    const summary = await runSeed();

    expect(summary).toEqual({ inserted: 0, existing: 9999, skipped: 1 });
    expect(await references.countDocuments()).toBe(9998);
    expect(await references.findById(edited?._id)).toMatchObject({ title: "Edited by the librarian" });
    expect(await connection.model(USER_MODEL).countDocuments({ role: "LIBRARIAN" })).toBe(1);
  }, 120_000);
});
