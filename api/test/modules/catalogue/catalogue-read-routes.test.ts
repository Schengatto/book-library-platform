import { randomUUID } from "node:crypto";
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
import { createMemberFixture, createReferenceFixture } from "../../support/circulation-fixtures";
import { TEST_APP_BASE_URL, loginAs, loginWithEmail } from "../../support/login-as";

const POTTER = { isbn: "0439139600", title: "Harry Potter", author: "J.K. Rowling", year: 2000 };

describe("catalogue read routes", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  let memberCookie: string;
  let potterId: string;

  const get = (path: string) => request(app).get(path).set("Cookie", memberCookie);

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
    const potter = await connection
      .model(REFERENCE_MODEL)
      .create({ ...POTTER, publisher: "Bloomsbury", copies: 4, committed: 1, ...deriveSearchFields(POTTER) });
    potterId = potter.id as string;
    memberCookie = await loginAs(app, connection, "MEMBER");
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("answers 401 without a session cookie", async () => {
    expect((await request(app).get("/api/v1/references?title=potter")).status).toBe(401);
    expect((await request(app).get(`/api/v1/references/${potterId}`)).status).toBe(401);
  });

  it("answers the page shape with copies and free copies", async () => {
    const response = await get("/api/v1/references?title=potter");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      items: [{ id: potterId, isbn: POTTER.isbn, title: POTTER.title, author: POTTER.author, year: 2000, copies: 4, freeCopies: 3 }],
      nextCursor: null,
    });
  });

  it("lets a librarian search too", async () => {
    const librarianCookie = await loginAs(app, connection, "LIBRARIAN");
    const response = await request(app).get("/api/v1/references?author=rowling").set("Cookie", librarianCookie);

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
  });

  it.each([
    ["yearFrom greater than yearTo", "yearFrom=2001&yearTo=1999"],
    ["an unknown query field", "title=potter&colour=red"],
    ["a cursor that does not decode", "title=potter&cursor=%25%25"],
    ["a cursor of the other order", `title=potter&cursor=${Buffer.from('{"y":1,"k":"x"}').toString("base64url")}`],
    ["a year that is not a number", "yearFrom=abc"],
    ["a title sent twice", "title=a&title=b"],
  ])("answers 400 VALIDATION_ERROR on %s", async (_label, query) => {
    const response = await get(`/api/v1/references?${query}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 422 REFINE_SEARCH when the words are all stop-words", async () => {
    const response = await get("/api/v1/references?title=the");

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("REFINE_SEARCH");
  });

  it("answers the book of a reference", async () => {
    const response = await get(`/api/v1/references/${potterId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: potterId,
      isbn: POTTER.isbn,
      title: POTTER.title,
      author: POTTER.author,
      year: 2000,
      publisher: "Bloomsbury",
      retailPriceCents: 2000,
      copies: 4,
      committed: 1,
      freeCopies: 3,
      myBorrowing: null,
      myWaitlist: null,
    });
  });

  it("shows the active hold of the member as myBorrowing", async () => {
    const heldReferenceId = await createReferenceFixture(connection);
    const email = `holder-${randomUUID()}@library.test`;
    await createMemberFixture(connection, { email, loginable: true });
    const holderCookie = await loginWithEmail(app, email);
    const holdResponse = await request(app)
      .post(`/api/v1/references/${heldReferenceId}/holds`)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .set("Cookie", holderCookie);

    const response = await request(app).get(`/api/v1/references/${heldReferenceId}`).set("Cookie", holderCookie);

    expect(response.body.myBorrowing).toEqual({
      id: holdResponse.body.id,
      status: "HELD",
      holdExpiresAt: "2027-03-03T10:00:00.000Z",
      dueDate: null,
    });
  });

  it("answers myBorrowing null to a librarian", async () => {
    const librarianCookie = await loginAs(app, connection, "LIBRARIAN");

    const response = await request(app).get(`/api/v1/references/${potterId}`).set("Cookie", librarianCookie);

    expect(response.body.myBorrowing).toBeNull();
  });

  it.each([["abc"], ["507f1f77bcf86cd799439011"], ["123456789012"]])("answers 404 for the id %s", async (id) => {
    const response = await get(`/api/v1/references/${id}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
