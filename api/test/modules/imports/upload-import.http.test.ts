import { Types } from "mongoose";
import { IMPORT_LOCK_MODEL } from "#src/modules/imports/import-lock-model";
import { IMPORT_UPLOAD_MODEL } from "#src/modules/imports/import-upload-model";
import { startImportsHarness, type ImportsHarness } from "../../support/imports-harness";

const CSV = ",id,title,author,publication_year,publisher\n0,0002005018,Clara Callan,Richard Bruce Wright,2001,HarperFlamingo\n";
const FIVE_MEGABYTES = 5 * 1024 * 1024;

describe("POST /imports", () => {
  let harness: ImportsHarness;

  beforeAll(async () => {
    harness = await startImportsHarness();
  }, 120_000);

  beforeEach(async () => {
    await harness.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await harness.database.stop();
  });

  it("stores the file, takes the lock, queues the job and answers 202 with the run id", async () => {
    const enqueue = jest.spyOn(harness.jobQueue, "enqueue");

    const response = await harness.upload(CSV);

    const { runId } = response.body as { runId: string };
    expect(response.status).toBe(202);
    expect(runId).toMatch(/^[0-9a-f]{24}$/);
    expect(enqueue).toHaveBeenCalledWith("scheduled", "catalogue-import", { runId }, { jobId: `catalogue-import-${runId}`, attempts: 1 });
    const upload = await harness.connection.model(IMPORT_UPLOAD_MODEL).findById(runId).lean<{ csv: Buffer }>();
    expect(upload?.csv.toString()).toBe(CSV);
    expect(await harness.connection.model(IMPORT_LOCK_MODEL).findById("catalogue").lean()).toMatchObject({
      runId: new Types.ObjectId(runId),
    });
  });

  it("accepts a file of exactly 5 MB", async () => {
    const response = await harness.upload(Buffer.alloc(FIVE_MEGABYTES, "a"));

    expect(response.status).toBe(202);
  });

  it("answers 413 PAYLOAD_TOO_LARGE over 5 MB and keeps nothing", async () => {
    const response = await harness.upload(Buffer.alloc(FIVE_MEGABYTES + 1, "a"));

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(await harness.connection.model(IMPORT_LOCK_MODEL).countDocuments()).toBe(0);
  });

  it("answers 415 UNSUPPORTED_MEDIA_TYPE when the content type is not text/csv", async () => {
    const response = await harness.upload(JSON.stringify({ a: 1 }), { contentType: "application/json" });

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("answers 400 VALIDATION_ERROR on an empty body", async () => {
    const response = await harness.upload("");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(await harness.connection.model(IMPORT_LOCK_MODEL).countDocuments()).toBe(0);
  });

  it("answers 403 FORBIDDEN when the origin is not the application", async () => {
    const response = await harness.upload(CSV, { origin: "http://evil.example" });

    expect(response.status).toBe(403);
  });

  it("answers 403 FORBIDDEN to a member and 401 without a session", async () => {
    const member = await harness.upload(CSV, { cookie: harness.memberCookie });
    const anonymous = await harness.upload(CSV, { cookie: "" });

    expect([member.status, member.body.error.code]).toEqual([403, "FORBIDDEN"]);
    expect([anonymous.status, anonymous.body.error.code]).toEqual([401, "UNAUTHENTICATED"]);
  });

  it("answers 409 IMPORT_IN_PROGRESS with the run id of the holder while the lease is held", async () => {
    const first = await harness.upload(CSV);

    const second = await harness.upload(CSV);

    expect(second.status).toBe(409);
    expect(second.body.error).toMatchObject({ code: "IMPORT_IN_PROGRESS", details: { runId: first.body.runId } });
    expect(await harness.connection.model(IMPORT_UPLOAD_MODEL).countDocuments()).toBe(1);
  });

  it("takes the lock again once the lease is over", async () => {
    const first = await harness.upload(CSV);
    harness.clock.advance({ hours: 1 });

    const second = await harness.upload(CSV);

    expect(second.status).toBe(202);
    expect(second.body.runId).not.toBe(first.body.runId);
    expect(await harness.connection.model(IMPORT_LOCK_MODEL).findById("catalogue").lean()).toMatchObject({
      runId: new Types.ObjectId(second.body.runId as string),
    });
  });

  it("releases the lock and the file when the job cannot be queued", async () => {
    jest.spyOn(harness.jobQueue, "enqueue").mockRejectedValueOnce(new Error("redis down"));

    const response = await harness.upload(CSV);

    expect(response.status).toBe(500);
    expect(await harness.connection.model(IMPORT_LOCK_MODEL).countDocuments()).toBe(0);
    expect(await harness.connection.model(IMPORT_UPLOAD_MODEL).countDocuments()).toBe(0);
  });
});
