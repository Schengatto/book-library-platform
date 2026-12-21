import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import type { CsvRow } from "#src/modules/catalogue/import/csv-row";
import { REFERENCES_PER_BULK_WRITE, importReferences } from "#src/modules/catalogue/import/import-references";
import { IMPORT_ANOMALY_MODEL } from "#src/modules/catalogue/import/import-anomaly-model";
import { IMPORT_RUN_MODEL } from "#src/modules/catalogue/import/import-run-model";
import type { CsvEntry } from "#src/modules/catalogue/import/read-csv";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import type { Logger } from "#src/shared/logging/logger";
import { FINISHED_AT, createImportContext, csvRow, entriesOf, isbn13 } from "../../../support/import-fixtures";

const CONCURRENT_BATCHES = 4;

function buildRows(count: number): CsvRow[] {
  return Array.from({ length: count }, (_, index) => csvRow({ id: isbn13(index + 1), title: `Title ${String(index)}` }));
}

describe("importReferences best-effort failure paths", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let logger: Logger;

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
    logger = { warn: jest.fn(), info: jest.fn(), error: jest.fn() } as unknown as Logger;
    await Promise.all([REFERENCE_MODEL, IMPORT_RUN_MODEL, IMPORT_ANOMALY_MODEL].map((name) => connection.model(name).deleteMany({})));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("goes on loading the references when the run cannot be recorded", async () => {
    jest.spyOn(connection.model(IMPORT_RUN_MODEL), "create").mockRejectedValueOnce(new Error("runs unavailable"));
    const context = createImportContext();

    const summary = await importReferences(connection, entriesOf(buildRows(3)), logger, context);

    expect(summary).toMatchObject({ recordsRead: 3, inserted: 3 });
    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(3);
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ runId: context.runId }), "Import run could not be recorded");
  });

  it("rethrows the original error when closing the aborted run fails too", async () => {
    jest.spyOn(connection.model(IMPORT_RUN_MODEL), "updateOne").mockImplementationOnce((() => {
      throw new Error("runs unavailable");
    }) as never);
    const failingEntries = (async function* (): AsyncGenerator<CsvEntry> {
      await Promise.resolve();
      yield { kind: "row", row: csvRow(), line: 2 };
      throw new Error("disk gone");
    })();

    await expect(importReferences(connection, failingEntries, logger, createImportContext())).rejects.toThrow("disk gone");

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ status: "ABORTED" }), "Import run could not be closed");
  });

  it("waits for the other batches, records IMPORT_ABORTED, closes the run as ABORTED and rethrows when a batch write is rejected", async () => {
    const referenceModel = connection.model(REFERENCE_MODEL);
    jest.spyOn(referenceModel, "bulkWrite").mockRejectedValueOnce(new Error("network down"));
    const context = createImportContext();

    await expect(importReferences(connection, entriesOf(buildRows(CONCURRENT_BATCHES * REFERENCES_PER_BULK_WRITE)), logger, context)).rejects.toThrow(
      "network down",
    );

    expect(await referenceModel.countDocuments()).toBe((CONCURRENT_BATCHES - 1) * REFERENCES_PER_BULK_WRITE);
    expect(await connection.model(IMPORT_ANOMALY_MODEL).find({ runId: context.runId }).lean()).toMatchObject([
      { kind: "IMPORT_ABORTED", line: 0, detail: "The import stopped on an internal error" },
    ]);
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ runId: context.runId, err: expect.objectContaining({ message: "network down" }) }), "Import aborted");
    expect(await connection.model(IMPORT_RUN_MODEL).findById(context.runId).lean()).toMatchObject({
      status: "ABORTED",
      finishedAt: FINISHED_AT,
      anomaliesByKind: { IMPORT_ABORTED: 1 },
    });
  });
});
