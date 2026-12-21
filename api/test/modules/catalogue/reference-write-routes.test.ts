import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createApp } from "#src/app";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { TEST_APP_BASE_URL, loginAs } from "../../support/login-as";

const MINIMAL_BODY = { isbn: "123456789x", title: "Dune", author: "Frank Herbert" };
const UNKNOWN_ID = "507f1f77bcf86cd799439011";

describe("catalogue write routes", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createApp>;
  let clock: FakeClock;
  let librarianCookie: string;
  let memberCookie: string;

  const write = (method: "post" | "patch" | "delete", path: string, cookie?: string) => {
    const call = request(app)[method](path).set("Origin", TEST_APP_BASE_URL).set("Content-Type", "application/json");
    return cookie === undefined ? call : call.set("Cookie", cookie);
  };

  const createReference = async (body: Record<string, unknown>) =>
    (await write("post", "/api/v1/references", librarianCookie).send(body)).body as { id: string };

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    clock = new FakeClock(new Date("2027-03-01T10:00:00Z"));
    app = createApp({
      connection,
      logger: createLogger("silent"),
      businessClock: clock,
      realClock: clock,
      appBaseUrl: TEST_APP_BASE_URL,
      paymentWebhookSecret: "test-webhook-secret",
    });
    librarianCookie = await loginAs(app, connection, "LIBRARIAN");
    memberCookie = await loginAs(app, connection, "MEMBER");
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it.each([
    ["post", "/api/v1/references"],
    ["patch", `/api/v1/references/${UNKNOWN_ID}`],
    ["delete", `/api/v1/references/${UNKNOWN_ID}`],
  ] as const)("refuses a member on %s %s with 403", async (method, path) => {
    const response = await write(method, path, memberCookie).send({});

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it.each([
    ["post", "/api/v1/references"],
    ["patch", `/api/v1/references/${UNKNOWN_ID}`],
    ["delete", `/api/v1/references/${UNKNOWN_ID}`],
  ] as const)("refuses a request without cookie on %s %s with 401", async (method, path) => {
    const response = await write(method, path).send({});

    expect(response.status).toBe(401);
  });

  it("adds a reference with the default price and copies and a normalised ISBN", async () => {
    const response = await write("post", "/api/v1/references", librarianCookie).send(MINIMAL_BODY);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      isbn: "123456789X",
      title: "Dune",
      author: "Frank Herbert",
      year: null,
      publisher: null,
      retailPriceCents: 2000,
      copies: 4,
      committed: 0,
      freeCopies: 4,
    });
  });

  it("answers 409 ISBN_TAKEN for the same ISBN again", async () => {
    const response = await write("post", "/api/v1/references", librarianCookie).send(MINIMAL_BODY);

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: "ISBN_TAKEN", details: { field: "isbn" } });
  });

  it.each([
    ["a title of 301 characters", { ...MINIMAL_BODY, isbn: "0000000001", title: "t".repeat(301) }],
    ["an invalid ISBN", { ...MINIMAL_BODY, isbn: "12345" }],
    ["copies above 1000", { ...MINIMAL_BODY, isbn: "0000000002", copies: 1001 }],
    ["a price above the maximum", { ...MINIMAL_BODY, isbn: "0000000003", retailPriceCents: 10_000_001 }],
    ["a fractional price", { ...MINIMAL_BODY, isbn: "0000000004", retailPriceCents: 12.5 }],
    ["an unknown field", { ...MINIMAL_BODY, isbn: "0000000005", committed: 2 }],
  ])("answers 400 for %s", async (_label, body) => {
    const response = await write("post", "/api/v1/references", librarianCookie).send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("reads the year limit from the business clock in Brussels", async () => {
    clock.set(new Date("2026-12-31T23:30:00Z"));
    const accepted = await write("post", "/api/v1/references", librarianCookie).send({
      ...MINIMAL_BODY,
      isbn: "0000000006",
      year: 2027,
    });
    const refused = await write("post", "/api/v1/references", librarianCookie).send({
      ...MINIMAL_BODY,
      isbn: "0000000007",
      year: 2028,
    });
    clock.set(new Date("2027-03-01T10:00:00Z"));

    expect(accepted.status).toBe(201);
    expect(refused.status).toBe(400);
  });

  it("edits the fields and lets the search find the new title", async () => {
    const { id } = await createReference({ isbn: "0000000008", title: "Old Title", author: "Some Author" });

    const response = await write("patch", `/api/v1/references/${id}`, librarianCookie).send({
      title: "Brand New Title",
      publisher: "",
      retailPriceCents: 2500,
    });
    const found = await request(app).get("/api/v1/references?title=brand").set("Cookie", memberCookie);
    const stale = await request(app).get("/api/v1/references?title=old").set("Cookie", memberCookie);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id, title: "Brand New Title", publisher: null, retailPriceCents: 2500 });
    expect(found.body.items.map((item: { id: string }) => item.id)).toEqual([id]);
    expect(stale.body.items).toEqual([]);
  });

  it("refuses to lower the copies below the committed ones", async () => {
    const { id } = await createReference({ isbn: "0000000009", title: "Busy Book", author: "Busy Author" });
    await connection.model(REFERENCE_MODEL).updateOne({ _id: id }, { committed: 3 });

    const refused = await write("patch", `/api/v1/references/${id}`, librarianCookie).send({ copies: 2 });
    const accepted = await write("patch", `/api/v1/references/${id}`, librarianCookie).send({ copies: 3 });

    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatchObject({ code: "COPIES_BELOW_COMMITTED", details: { field: "copies", committed: 3 } });
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ copies: 3, freeCopies: 0 });
  });

  it.each([
    ["an isbn", { isbn: "0000000010" }],
    ["an empty body", {}],
    ["a year after the current one", { year: 2028 }],
  ])("answers 400 on PATCH with %s", async (_label, body) => {
    const { id } = await createReference({ isbn: `99999${String(Math.random()).slice(2, 7)}`, title: "Plain", author: "Plain" });

    const response = await write("patch", `/api/v1/references/${id}`, librarianCookie).send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it.each([
    ["patch", { title: "x" }],
    ["delete", {}],
  ] as const)("answers 404 on %s for an unknown id and for abc", async (method, body) => {
    const unknown = await write(method, `/api/v1/references/${UNKNOWN_ID}`, librarianCookie).send(body);
    const malformed = await write(method, "/api/v1/references/abc", librarianCookie).send(body);

    expect(unknown.status).toBe(404);
    expect(malformed.status).toBe(404);
    expect(malformed.body.error.code).toBe("NOT_FOUND");
  });

  it("answers 400 on DELETE with a non-empty body and keeps the reference", async () => {
    const { id } = await createReference({ isbn: `99999${String(Math.random()).slice(2, 7)}`, title: "Kept", author: "Kept" });

    const response = await write("delete", `/api/v1/references/${id}`, librarianCookie).send({ force: true });
    const kept = await request(app).get(`/api/v1/references/${id}`).set("Cookie", memberCookie);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(kept.status).toBe(200);
  });

  it("deletes an unused reference with 204 and refuses one in use", async () => {
    const free = await createReference({ isbn: "0000000011", title: "Free Book", author: "Free Author" });
    const busy = await createReference({ isbn: "0000000012", title: "Used Book", author: "Used Author" });
    await connection.model(REFERENCE_MODEL).updateOne({ _id: busy.id }, { committed: 1 });

    const deleted = await write("delete", `/api/v1/references/${free.id}`, librarianCookie);
    const refused = await write("delete", `/api/v1/references/${busy.id}`, librarianCookie);
    const gone = await request(app).get(`/api/v1/references/${free.id}`).set("Cookie", memberCookie);
    const kept = await request(app).get(`/api/v1/references/${busy.id}`).set("Cookie", memberCookie);

    expect(deleted.status).toBe(204);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("REFERENCE_IN_USE");
    expect(gone.status).toBe(404);
    expect(kept.status).toBe(200);
  });
});
