import { createReadStream } from "node:fs";
import { resolve } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { upsertLibrarian } from "#src/modules/auth/upsert-librarian";
import { importReferences } from "#src/modules/catalogue/import/import-references";
import { IMPORT_RUN_MODEL } from "#src/modules/catalogue/import/import-run-model";
import { readCsvEntries } from "#src/modules/catalogue/import/read-csv";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { IMPORTED_AT, createImportContext } from "./support/import-fixtures";

const SAMPLE_CSV_PATH = resolve(__dirname, "../../resources/books_sample.csv");
const CREDENTIALS = { email: "Librarian@Library.local", password: "change-me" };
const SAMPLE_ANOMALIES = { INVALID_ISBN: 1, DUPLICATE_IN_FILE: 1 };

describe("seed", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  const logger = createLogger("silent");

  const runSeed = async () => {
    const context = createImportContext();
    const summary = await importReferences(connection, readCsvEntries(createReadStream(SAMPLE_CSV_PATH)), logger, context);
    await upsertLibrarian(connection, CREDENTIALS, IMPORTED_AT);
    return { summary, runId: context.runId };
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

  it("imports the sample file, records its two anomalies and creates one librarian", async () => {
    const { summary, runId } = await runSeed();

    expect(summary).toEqual({ recordsRead: 10000, inserted: 9998, existing: 0, skipped: 2, anomaliesByKind: SAMPLE_ANOMALIES });
    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(9998);
    expect(await connection.model(IMPORT_RUN_MODEL).findById(runId).lean()).toMatchObject({ status: "COMPLETED", recordsRead: 10000 });
    expect(await connection.model(USER_MODEL).countDocuments({ role: "LIBRARIAN", email: "librarian@library.local" })).toBe(1);
  }, 120_000);

  it("keeps a librarian edit on the second run", async () => {
    const references = connection.model(REFERENCE_MODEL);
    const edited = await references.findOneAndUpdate({}, { title: "Edited by the librarian" });

    const { summary } = await runSeed();

    expect(summary).toEqual({ recordsRead: 10000, inserted: 0, existing: 9998, skipped: 2, anomaliesByKind: SAMPLE_ANOMALIES });
    expect(await references.countDocuments()).toBe(9998);
    expect(await references.findById(edited?._id)).toMatchObject({ title: "Edited by the librarian" });
    expect(await connection.model(USER_MODEL).countDocuments({ role: "LIBRARIAN" })).toBe(1);
    expect(await connection.model(IMPORT_RUN_MODEL).countDocuments()).toBe(2);
  }, 120_000);
});
