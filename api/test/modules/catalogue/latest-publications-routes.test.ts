import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { TEST_APP_BASE_URL, loginAs } from "../../support/login-as";

const POTTER = { isbn: "0439139600", title: "Harry Potter", author: "J.K. Rowling", year: 2000 };
const LATEST_PATH = "/api/v1/references/latest-publications";

describe("latest publications route", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  let memberCookie: string;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    const clock = new FakeClock(new Date("2027-03-01T10:00:00Z"));
    app = createTestApp({
      connection,
      logger: createLogger("silent"),
      businessClock: clock,
      realClock: clock,
      appBaseUrl: TEST_APP_BASE_URL,
      paymentWebhookSecret: "test-webhook-secret",
    });
    await connection
      .model(REFERENCE_MODEL)
      .create({ ...POTTER, publisher: "Bloomsbury", copies: 4, committed: 1, ...deriveSearchFields(POTTER) });
    memberCookie = await loginAs(app, connection, "MEMBER");
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("answers 401 without a session cookie", async () => {
    expect((await request(app).get(LATEST_PATH)).status).toBe(401);
  });

  it("answers the list to a member, not a 404 from the id route", async () => {
    const response = await request(app).get(LATEST_PATH).set("Cookie", memberCookie);

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].title).toBe(POTTER.title);
  });

  it("answers the list to a librarian", async () => {
    const librarianCookie = await loginAs(app, connection, "LIBRARIAN");

    const response = await request(app).get(LATEST_PATH).set("Cookie", librarianCookie);

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
  });

  it("answers 400 VALIDATION_ERROR on an unknown query parameter", async () => {
    const response = await request(app).get(`${LATEST_PATH}?title=potter`).set("Cookie", memberCookie);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers the same item keys as the search", async () => {
    const latest = await request(app).get(LATEST_PATH).set("Cookie", memberCookie);
    const search = await request(app).get("/api/v1/references?title=potter").set("Cookie", memberCookie);

    expect(Object.keys(latest.body.items[0]).sort()).toEqual(Object.keys(search.body.items[0]).sort());
    expect(Object.keys(latest.body)).toEqual(["items"]);
  });
});
