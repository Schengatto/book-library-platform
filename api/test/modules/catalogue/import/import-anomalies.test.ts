import { createReadStream } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { importReferences } from "#src/modules/catalogue/import/import-references";
import { IMPORT_ANOMALY_MODEL } from "#src/modules/catalogue/import/import-anomaly-model";
import { IMPORT_RUN_MODEL } from "#src/modules/catalogue/import/import-run-model";
import { readCsvEntries, type CsvEntry } from "#src/modules/catalogue/import/read-csv";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import type { Logger } from "#src/shared/logging/logger";
import { MAX_STORED_ANOMALIES_PER_RUN, MAX_STORED_TEXT_LENGTH } from "#src/modules/catalogue/import/anomaly-recorder";
import { createLogger } from "#src/shared/logging/logger";
import { FINISHED_AT, IMPORTED_AT, createImportContext, csvRow, entriesOf, isbn13 } from "../../../support/import-fixtures";

const HEADER = ",id,title,author,publication_year,publisher";

describe("importReferences anomalies", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let directory: string;
  const silentLogger = createLogger("silent");

  const setValidator = async (modelName: string, validator: object): Promise<void> => {
    const { name } = connection.model(modelName).collection;
    await connection.db?.command({ collMod: name, validator, validationLevel: "strict", validationAction: "error" });
  };

  const findAnomalies = async (runId: unknown) => connection.model(IMPORT_ANOMALY_MODEL).find({ runId }).sort({ line: 1 }).lean();

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    directory = await mkdtemp(join(tmpdir(), "import-anomalies-"));
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
    await rm(directory, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await Promise.all([REFERENCE_MODEL, IMPORT_RUN_MODEL, IMPORT_ANOMALY_MODEL].map((name) => connection.model(name).deleteMany({})));
    await Promise.all([REFERENCE_MODEL, IMPORT_ANOMALY_MODEL].map((name) => setValidator(name, {})));
  });

  it("records each anomaly with where and what, loads the valid rows and completes the run", async () => {
    const context = createImportContext();
    const rows = [
      csvRow({ row_id: "0", id: isbn13(1) }),
      csvRow({ row_id: "1", id: "B00009ANY9" }),
      csvRow({ row_id: "2", id: isbn13(2), publication_year: "19x4" }),
      csvRow({ row_id: "3", id: isbn13(1) }),
      csvRow({ row_id: "4", id: isbn13(3), publication_year: "0" }),
    ];

    const summary = await importReferences(connection, entriesOf(rows), silentLogger, context);

    expect(summary).toEqual({
      recordsRead: 5,
      inserted: 3,
      existing: 0,
      skipped: 2,
      anomaliesByKind: { INVALID_ISBN: 1, INVALID_YEAR: 1, DUPLICATE_IN_FILE: 1 },
    });
    expect(await findAnomalies(context.runId)).toMatchObject([
      { kind: "INVALID_ISBN", rowId: "1", line: 3, isbn: "B00009ANY9", detail: null },
      { kind: "INVALID_YEAR", rowId: "2", line: 4, isbn: isbn13(2), detail: "19x4" },
      { kind: "DUPLICATE_IN_FILE", rowId: "3", line: 5, isbn: isbn13(1) },
    ]);
    expect(await connection.model(REFERENCE_MODEL).findOne({ isbn: isbn13(2) }).lean()).toMatchObject({ year: null });
    expect(await connection.model(IMPORT_RUN_MODEL).findById(context.runId).lean()).toMatchObject({
      source: "seed",
      status: "COMPLETED",
      startedAt: IMPORTED_AT,
      finishedAt: FINISHED_AT,
      recordsRead: 5,
      inserted: 3,
      skipped: 2,
      anomaliesByKind: { INVALID_ISBN: 1, INVALID_YEAR: 1, DUPLICATE_IN_FILE: 1 },
    });
  });

  it("does not mark an isbn as seen when its first row fails validation", async () => {
    const context = createImportContext();
    const rows = [csvRow({ id: isbn13(1), title: "" }), csvRow({ id: isbn13(1) })];

    const summary = await importReferences(connection, entriesOf(rows), silentLogger, context);

    expect(summary).toMatchObject({ inserted: 1, skipped: 1, anomaliesByKind: { EMPTY_TITLE: 1 } });
  });

  it("reports the line and row id of an anomalous row that follows a malformed record", async () => {
    const path = join(directory, "malformed.csv");
    const lines = [HEADER, `0,${isbn13(1)},T,Au,2000,P`, "1,short", `2,not-an-isbn,T,Au,2000,P`, `3,${isbn13(2)},T,Au,2000,P`];
    await writeFile(path, `${lines.join("\n")}\n`);
    const context = createImportContext();

    const summary = await importReferences(connection, readCsvEntries(createReadStream(path)), silentLogger, context);

    expect(summary).toMatchObject({ recordsRead: 4, inserted: 2, skipped: 2, anomaliesByKind: { MALFORMED_ROW: 1, INVALID_ISBN: 1 } });
    expect(await findAnomalies(context.runId)).toMatchObject([
      { kind: "MALFORMED_ROW", rowId: null, line: 3, isbn: null },
      { kind: "INVALID_ISBN", rowId: "2", line: 4, isbn: "not-an-isbn" },
    ]);
  });

  it("records a failed write against its row while the other rows load", async () => {
    await setValidator(REFERENCE_MODEL, { title: { $ne: "Rejected by the database" } });
    const context = createImportContext();
    const rows = [csvRow({ row_id: "0", id: isbn13(1) }), csvRow({ row_id: "1", id: isbn13(2), title: "Rejected by the database" }), csvRow({ row_id: "2", id: isbn13(3) })];

    const summary = await importReferences(connection, entriesOf(rows), silentLogger, context);

    expect(summary).toMatchObject({ inserted: 2, skipped: 1, anomaliesByKind: { WRITE_FAILED: 1 } });
    expect(await findAnomalies(context.runId)).toMatchObject([
      { kind: "WRITE_FAILED", rowId: "1", line: 3, isbn: isbn13(2), detail: "The batch could not be written" },
    ]);
    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(2);
  });

  it("goes on and logs an error when the anomalies cannot be written", async () => {
    await setValidator(IMPORT_ANOMALY_MODEL, { kind: { $ne: "INVALID_ISBN" } });
    const logger = { warn: jest.fn(), info: jest.fn(), error: jest.fn() } as unknown as Logger;
    const context = createImportContext();

    const summary = await importReferences(connection, entriesOf([csvRow({ id: isbn13(1) }), csvRow({ id: "bad" })]), logger, context);

    expect(summary).toMatchObject({ inserted: 1, anomaliesByKind: { INVALID_ISBN: 1 } });
    expect(await findAnomalies(context.runId)).toEqual([]);
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ lostAnomalies: 1 }), "Import anomalies could not be recorded");
    expect(await connection.model(IMPORT_RUN_MODEL).findById(context.runId).lean()).toMatchObject({ status: "COMPLETED" });
  });

  it("closes the run as ABORTED, records IMPORT_ABORTED and rethrows when the reader fails", async () => {
    const failingEntries = (async function* (): AsyncGenerator<CsvEntry> {
      await Promise.resolve();
      yield { kind: "row", row: csvRow({ id: "bad" }), line: 2 };
      throw new Error("disk gone");
    })();
    const context = createImportContext();

    await expect(importReferences(connection, failingEntries, silentLogger, context)).rejects.toThrow("disk gone");

    expect(await connection.model(IMPORT_RUN_MODEL).findById(context.runId).lean()).toMatchObject({
      status: "ABORTED",
      finishedAt: FINISHED_AT,
      anomaliesByKind: { INVALID_ISBN: 1, IMPORT_ABORTED: 1 },
    });
    expect(await findAnomalies(context.runId)).toMatchObject([
      { kind: "IMPORT_ABORTED", line: 0, detail: "The import stopped on an internal error" },
      { kind: "INVALID_ISBN", line: 2 },
    ]);
  });

  it("stores at most 10 000 anomalies, counts every one and logs only the stored ones with their kind and line", async () => {
    const logger = { warn: jest.fn(), info: jest.fn(), error: jest.fn() } as unknown as Logger;
    const context = createImportContext();
    const rows = Array.from({ length: MAX_STORED_ANOMALIES_PER_RUN + 25 }, (_, index) => csvRow({ row_id: String(index), id: "bad" }));

    const summary = await importReferences(connection, entriesOf(rows), logger, context);

    expect(summary.anomaliesByKind).toEqual({ INVALID_ISBN: MAX_STORED_ANOMALIES_PER_RUN + 25 });
    expect(await connection.model(IMPORT_ANOMALY_MODEL).countDocuments({ runId: context.runId })).toBe(MAX_STORED_ANOMALIES_PER_RUN);
    expect(logger.warn).toHaveBeenCalledTimes(MAX_STORED_ANOMALIES_PER_RUN);
    expect(logger.warn).toHaveBeenCalledWith({ runId: context.runId, kind: "INVALID_ISBN", line: 2 }, "Import anomaly");
  }, 60_000);

  it("truncates the stored row id, isbn and detail to 200 characters", async () => {
    const context = createImportContext();
    const longText = "x".repeat(MAX_STORED_TEXT_LENGTH + 50);

    await importReferences(connection, entriesOf([csvRow({ row_id: longText, id: longText })]), silentLogger, context);

    const [stored] = await connection.model(IMPORT_ANOMALY_MODEL).find({ runId: context.runId }).lean<{ rowId: string; isbn: string }[]>();
    expect([stored?.rowId, stored?.isbn]).toEqual(["x".repeat(MAX_STORED_TEXT_LENGTH), "x".repeat(MAX_STORED_TEXT_LENGTH)]);
  });
});
