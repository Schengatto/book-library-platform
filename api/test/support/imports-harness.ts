import type { Connection, Types } from "mongoose";
import request from "supertest";
import { IMPORT_ANOMALY_MODEL } from "#src/modules/catalogue/import/import-anomaly-model";
import { IMPORT_RUN_MODEL } from "#src/modules/catalogue/import/import-run-model";
import { IMPORT_LOCK_MODEL } from "#src/modules/imports/import-lock-model";
import { IMPORT_UPLOAD_MODEL } from "#src/modules/imports/import-upload-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { createTestApp } from "./create-test-app";
import { FIXTURE_NOW } from "./circulation-fixtures";
import { TEST_APP_BASE_URL, loginAs } from "./login-as";
import { startReplicaSetDatabase, type TestDatabase } from "./replica-set-database";

export const MINUTE_MS = 60_000;

export interface UploadOptions {
  cookie?: string;
  contentType?: string;
  origin?: string;
}

export interface ImportsHarness {
  database: TestDatabase;
  connection: Connection;
  clock: FakeClock;
  jobQueue: InMemoryJobQueue;
  librarianCookie: string;
  memberCookie: string;
  get(path: string, cookie?: string): request.Test;
  upload(body: Buffer | string, options?: UploadOptions): request.Test;
  insertRun(minutesAfterFixtureNow: number, overrides?: object): Promise<Types.ObjectId>;
  insertAnomalies(runId: Types.ObjectId, kind: string, count: number): Promise<unknown>;
  clear(): Promise<void>;
}

export async function startImportsHarness(): Promise<ImportsHarness> {
  const database = await startReplicaSetDatabase();
  const { connection } = database;
  const clock = new FakeClock(FIXTURE_NOW);
  const jobQueue = new InMemoryJobQueue();
  const app = createTestApp({
    connection,
    jobQueue,
    logger: createLogger("silent"),
    businessClock: clock,
    realClock: clock,
    appBaseUrl: TEST_APP_BASE_URL,
    paymentWebhookSecret: "test-webhook-secret",
  });

  const librarianCookie = await loginAs(app, connection, "LIBRARIAN");
  return {
    database,
    connection,
    clock,
    jobQueue,
    librarianCookie,
    memberCookie: await loginAs(app, connection, "MEMBER"),
    get(path, cookie) {
      const base = request(app).get(`/api/v1/imports${path}`);
      return cookie === undefined ? base : base.set("Cookie", cookie);
    },
    upload(body, { cookie = librarianCookie, contentType = "text/csv", origin = TEST_APP_BASE_URL } = {}) {
      return request(app).post("/api/v1/imports").set("Cookie", cookie).set("Origin", origin).set("Content-Type", contentType).send(body);
    },
    async insertRun(minutesAfterFixtureNow, overrides = {}) {
      const run = await connection.model(IMPORT_RUN_MODEL).create({
        source: "seed",
        startedAt: new Date(FIXTURE_NOW.getTime() + minutesAfterFixtureNow * MINUTE_MS),
        finishedAt: null,
        status: "RUNNING",
        recordsRead: 10,
        inserted: 7,
        existing: 1,
        skipped: 2,
        anomaliesByKind: { INVALID_ISBN: 2 },
        ...overrides,
      });
      return run._id as Types.ObjectId;
    },
    insertAnomalies(runId, kind, count) {
      return connection.model(IMPORT_ANOMALY_MODEL).insertMany(
        Array.from({ length: count }, (_unused, index) => ({
          runId,
          kind,
          line: index + 1,
          rowId: String(index),
          isbn: `isbn-${String(index)}`,
          detail: `detail ${String(index)}`,
        })),
      );
    },
    async clear() {
      await connection.model(IMPORT_RUN_MODEL).deleteMany({});
      await connection.model(IMPORT_ANOMALY_MODEL).deleteMany({});
      await connection.model(IMPORT_LOCK_MODEL).deleteMany({});
      await connection.model(IMPORT_UPLOAD_MODEL).deleteMany({});
    },
  };
}
