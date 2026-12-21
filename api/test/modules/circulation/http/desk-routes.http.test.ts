import { randomUUID } from "node:crypto";
import { Types, type Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { TEST_APP_BASE_URL, loginAs } from "../../../support/login-as";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

type Method = "get" | "post";

describe("desk routes", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  let librarianCookie: string;
  let memberCookie: string;
  const clock = new FakeClock(FIXTURE_NOW);
  const someId = new Types.ObjectId().toHexString();

  const call = (method: Method, path: string, cookie?: string, body: object = {}) => {
    const base = request(app)[method](`/api/v1${path}`);
    const withCookie = cookie === undefined ? base : base.set("Cookie", cookie);
    return method === "get"
      ? withCookie
      : withCookie.set("Origin", TEST_APP_BASE_URL).set("Content-Type", "application/json").send(body);
  };

  const heldBorrowing = async (email = `member-${randomUUID()}@library.test`) => {
    const memberId = await createMemberFixture(connection, { balanceCents: 5000, email });
    const referenceId = await createReferenceFixture(connection);
    return placeHoldFixture(connection, memberId, referenceId);
  };

  const routes: [Method, string][] = [
    ["get", "/desk/borrowings?email=a@library.test"],
    ["get", "/borrowings"],
    ["post", `/borrowings/${someId}/pickup`],
    ["post", `/borrowings/${someId}/return`],
  ];

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    app = createTestApp({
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

  beforeEach(async () => {
    clock.set(FIXTURE_NOW);
    await connection.model(BORROWING_MODEL).deleteMany({});
  });

  afterAll(async () => {
    await database.stop();
  });

  describe.each(routes)("%s %s", (method, path) => {
    it("answers 401 without a session cookie", async () => {
      const response = await call(method, path);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    });

    it("answers 403 FORBIDDEN to a member", async () => {
      const response = await call(method, path, memberCookie);

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    });

    it("lets a librarian in", async () => {
      const response = await call(method, path, librarianCookie);

      expect(response.status).not.toBe(401);
      expect(response.status).not.toBe(403);
    });
  });

  describe("GET /desk/borrowings", () => {
    it("answers the holds and loans found by email", async () => {
      const borrowing = await heldBorrowing("found@library.test");

      const response = await call("get", "/desk/borrowings?email=found%40library.test", librarianCookie);

      expect(response.status).toBe(200);
      expect(response.body.holds.map(({ id }: { id: string }) => id)).toEqual([borrowing._id.toHexString()]);
      expect(response.body.loans).toEqual([]);
      expect(response.headers["cache-control"]).toBe("no-store");
    });

    it("matches the email regardless of case and surrounding spaces", async () => {
      await heldBorrowing("mixed@library.test");

      const response = await call("get", "/desk/borrowings?email=%20Mixed%40Library.TEST", librarianCookie);

      expect(response.body.holds).toHaveLength(1);
    });

    it.each(["", "?email=a@library.test&isbn=0000000001", "?email=", "?isbn=abc", "?email=a@library.test&x=1"])(
      "answers 400 VALIDATION_ERROR for the query %p",
      async (query) => {
        const response = await call("get", `/desk/borrowings${query}`, librarianCookie);

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe("VALIDATION_ERROR");
      },
    );
  });

  describe("GET /borrowings", () => {
    it("answers the history page", async () => {
      const borrowing = await heldBorrowing();

      const response = await call("get", "/borrowings?status=HELD", librarianCookie);

      expect(response.status).toBe(200);
      expect(response.body.items.map(({ id }: { id: string }) => id)).toEqual([borrowing._id.toHexString()]);
      expect(response.body.nextCursor).toBeNull();
      expect(response.headers["cache-control"]).toBe("no-store");
    });

    it.each(["?status=NOPE", "?cursor=", "?other=1", `?cursor=${"a".repeat(601)}`, "?cursor=garbage"])(
      "answers 400 VALIDATION_ERROR for the query %p",
      async (query) => {
        const response = await call("get", `/borrowings${query}`, librarianCookie);

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe("VALIDATION_ERROR");
      },
    );
  });

  describe("POST /borrowings/:id/pickup and /return", () => {
    it("picks a hold up and then takes the loan back", async () => {
      const borrowing = await heldBorrowing();
      const id = borrowing._id.toHexString();

      const pickup = await call("post", `/borrowings/${id}/pickup`, librarianCookie);
      const giveBack = await call("post", `/borrowings/${id}/return`, librarianCookie);

      expect(pickup.status).toBe(200);
      expect(pickup.body.status).toBe("ON_LOAN");
      expect(giveBack.status).toBe(200);
      expect(giveBack.body.status).toBe("RETURNED");
      expect(giveBack.body.lateFeesCents).toBe(0);
    });

    it("answers 404 NOT_FOUND for a malformed id", async () => {
      const pickup = await call("post", "/borrowings/not-an-id/pickup", librarianCookie);
      const giveBack = await call("post", "/borrowings/not-an-id/return", librarianCookie);

      expect(pickup.status).toBe(404);
      expect(pickup.body.error.message).toBe("No active hold");
      expect(giveBack.status).toBe(404);
      expect(giveBack.body.error.message).toBe("No active loan");
    });

    it.each(["pickup", "return"])("answers 400 VALIDATION_ERROR when the %s body has unknown keys", async (action) => {
      const response = await call("post", `/borrowings/${someId}/${action}`, librarianCookie, { extra: true });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("keeps the member cancel route reachable for a member", async () => {
      const response = await call("post", `/borrowings/${someId}/cancel`, memberCookie);

      expect(response.status).toBe(404);
    });
  });
});
