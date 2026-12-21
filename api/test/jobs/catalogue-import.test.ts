import { Types, type Connection } from "mongoose";
import { registerCatalogueImport } from "#src/jobs/catalogue-import";
import { IMPORT_ANOMALY_MODEL } from "#src/modules/catalogue/import/import-anomaly-model";
import { IMPORT_RUN_MODEL } from "#src/modules/catalogue/import/import-run-model";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { IMPORT_LOCK_MODEL } from "#src/modules/imports/import-lock-model";
import { IMPORT_UPLOAD_MODEL } from "#src/modules/imports/import-upload-model";
import { createUploadService, type UploadService } from "#src/modules/imports/upload-service";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { FIXTURE_NOW } from "../support/circulation-fixtures";
import { isbn13 } from "../support/import-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../support/replica-set-database";

const HEADER = ",id,title,author,publication_year,publisher";
const csvOf = (...rows: string[]): Buffer => Buffer.from([HEADER, ...rows].join("\n") + "\n");

describe("catalogue import job", () => {
  let database: TestDatabase;
  let connection: Connection;
  let queue: InMemoryJobQueue;
  let uploads: UploadService;
  const logger = createLogger("silent");
  const clock = new FakeClock(FIXTURE_NOW);

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(async () => {
    queue = new InMemoryJobQueue();
    registerCatalogueImport(queue, { connection, businessClock: clock, realClock: clock, logger });
    uploads = createUploadService({ connection, realClock: clock, jobQueue: queue, logger });
    await Promise.all(
      [REFERENCE_MODEL, IMPORT_RUN_MODEL, IMPORT_ANOMALY_MODEL, IMPORT_LOCK_MODEL, IMPORT_UPLOAD_MODEL].map((name) =>
        connection.model(name).deleteMany({}),
      ),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await database.stop();
  });

  it("imports the uploaded file as a run with the source upload, then frees the lock and the file", async () => {
    const { runId } = await uploads.upload(csvOf(`0,${isbn13(1)},Title,Author,2001,Publisher`, "1,bad,Title,Author,2001,Publisher"));

    await queue.drain();

    expect(await connection.model(IMPORT_RUN_MODEL).findById(runId).lean()).toMatchObject({
      source: "upload",
      status: "COMPLETED",
      startedAt: FIXTURE_NOW,
      inserted: 1,
      anomaliesByKind: { INVALID_ISBN: 1 },
    });
    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(1);
    expect(await connection.model(IMPORT_LOCK_MODEL).countDocuments()).toBe(0);
    expect(await connection.model(IMPORT_UPLOAD_MODEL).countDocuments()).toBe(0);
  });

  it("accepts a new upload once the job is over", async () => {
    await uploads.upload(csvOf(`0,${isbn13(1)},Title,Author,2001,Publisher`));
    await queue.drain();

    await expect(uploads.upload(csvOf(`0,${isbn13(2)},Title,Author,2001,Publisher`))).resolves.toHaveProperty("runId");
  });

  it("closes the run as ABORTED, rethrows, and still frees the lock and the file when the write fails", async () => {
    jest.spyOn(connection.model(REFERENCE_MODEL), "bulkWrite").mockRejectedValue(new Error("network down"));
    const { runId } = await uploads.upload(csvOf(`0,${isbn13(1)},Title,Author,2001,Publisher`));

    await expect(queue.drain()).rejects.toThrow("network down");

    expect(await connection.model(IMPORT_RUN_MODEL).findById(runId).lean()).toMatchObject({ source: "upload", status: "ABORTED" });
    expect(await connection.model(IMPORT_LOCK_MODEL).countDocuments()).toBe(0);
    expect(await connection.model(IMPORT_UPLOAD_MODEL).countDocuments()).toBe(0);
  });

  it("frees the lock and does nothing else when the uploaded file is gone", async () => {
    const { runId } = await uploads.upload(csvOf(`0,${isbn13(1)},Title,Author,2001,Publisher`));
    await connection.model(IMPORT_UPLOAD_MODEL).deleteOne({ _id: runId });

    await queue.drain();

    expect(await connection.model(IMPORT_RUN_MODEL).countDocuments()).toBe(0);
    expect(await connection.model(IMPORT_LOCK_MODEL).countDocuments()).toBe(0);
  });

  it("discards the file without importing when the lease of the run was lost", async () => {
    const { runId } = await uploads.upload(csvOf(`0,${isbn13(1)},Title,Author,2001,Publisher`));
    const warn = jest.spyOn(logger, "warn");
    await connection.model(IMPORT_LOCK_MODEL).deleteOne({});

    await queue.drain();

    expect(await connection.model(IMPORT_RUN_MODEL).countDocuments()).toBe(0);
    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(0);
    expect(await connection.model(IMPORT_UPLOAD_MODEL).countDocuments({ _id: runId })).toBe(0);
    expect(warn).toHaveBeenCalledWith({ runId: new Types.ObjectId(runId) }, "Import lease lost, the uploaded file is discarded");
  });

  it("rejects a payload that is not a run id", async () => {
    await queue.enqueue("scheduled", "catalogue-import", { runId: "../etc/passwd" });

    await expect(queue.drain()).rejects.toThrow();
  });
});
