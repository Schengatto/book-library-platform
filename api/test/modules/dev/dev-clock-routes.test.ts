import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { WALLET_TRANSACTION_MODEL } from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { buildBusinessClock } from "#src/shared/clock/build-business-clock";
import { createClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { createLogger } from "#src/shared/logging/logger";
import { createMemberFixture } from "../../support/circulation-fixtures";
import { TEST_APP_BASE_URL, loginAs } from "../../support/login-as";
import { TEST_WEBHOOK_SECRET, createPaymentFixture, findStoredPayment, signedConfirmation } from "../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

const REAL_NOW = new Date("2026-12-19T10:00:00Z");
const TWO_DAYS_MS = 172_800_000;
const REFERENCE_OF_2027 = { isbn: "123456789x", title: "Dune", author: "Frank Herbert", year: 2027 };

describe("dev clock routes", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  let appWithoutTimeTravel: ReturnType<typeof createTestApp>;
  let readOffsetMs: jest.Mock<Promise<number>, []>;
  let librarianCookie: string;
  let memberCookie: string;

  const realClock = { now: () => REAL_NOW };

  const resetOffset = async () => {
    await connection.collection("settings").deleteMany({});
  };

  const postClock = (body: unknown, cookie: string | null = librarianCookie, target = app) => {
    const call = request(target).post("/api/v1/dev/clock").set("Origin", TEST_APP_BASE_URL).set("Content-Type", "application/json");
    return (cookie === null ? call : call.set("Cookie", cookie)).send(JSON.stringify(body));
  };

  const getClock = (cookie: string | null = librarianCookie, target = app) => {
    const call = request(target).get("/api/v1/dev/clock");
    return cookie === null ? call : call.set("Cookie", cookie);
  };

  const postReference = () =>
    request(app)
      .post("/api/v1/references")
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .set("Cookie", librarianCookie)
      .send(JSON.stringify(REFERENCE_OF_2027));

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    const realRepository = createClockOffsetRepository(connection);
    readOffsetMs = jest.fn(() => realRepository.readOffsetMs());
    const dependencies = {
      connection,
      logger: createLogger("silent"),
      realClock,
      appBaseUrl: TEST_APP_BASE_URL,
      paymentWebhookSecret: TEST_WEBHOOK_SECRET,
    };
    app = createTestApp({
      ...dependencies,
      businessClock: buildBusinessClock(true, realClock),
      featureTimeTravel: true,
      clockOffsetRepository: { ...realRepository, readOffsetMs },
    });
    appWithoutTimeTravel = createTestApp({
      ...dependencies,
      businessClock: new FakeClock(REAL_NOW),
      featureTimeTravel: false,
    });
    librarianCookie = await loginAs(app, connection, "LIBRARIAN");
    memberCookie = await loginAs(app, connection, "MEMBER");
  }, 120_000);

  beforeEach(async () => {
    await resetOffset();
    readOffsetMs.mockClear();
  });

  afterAll(async () => {
    await database.stop();
  });

  it("answers the real time and offset 0 when no document exists", async () => {
    const response = await getClock();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ offsetMs: 0, businessTime: "2026-12-19T10:00:00.000Z" });
  });

  it("advances the clock by days", async () => {
    const response = await postClock({ advanceDays: 2 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ offsetMs: TWO_DAYS_MS, businessTime: "2026-12-21T10:00:00.000Z" });
  });

  it("adds an advance by hours to the stored offset and shows it on the next GET", async () => {
    await postClock({ advanceDays: 2 });

    const advanced = await postClock({ advanceHours: 49 });
    const read = await getClock();

    expect(advanced.status).toBe(200);
    expect(advanced.body.offsetMs).toBe(349_200_000);
    expect(read.body).toEqual(advanced.body);
  });

  it("answers 401 UNAUTHENTICATED to an anonymous caller", async () => {
    const response = await getClock(null);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it.each([
    ["GET", () => getClock(memberCookie)],
    ["POST", () => postClock({ advanceDays: 1 }, memberCookie)],
  ])("answers 403 FORBIDDEN to a member on %s", async (_method, call) => {
    const response = await call();

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("answers 400 VALIDATION_ERROR to an invalid body and keeps the offset", async () => {
    const response = await postClock({ advanceDays: 0 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect((await getClock()).body.offsetMs).toBe(0);
  });

  it("answers 403 to a POST without Origin", async () => {
    const response = await request(app)
      .post("/api/v1/dev/clock")
      .set("Cookie", librarianCookie)
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ advanceDays: 1 }));

    expect(response.status).toBe(403);
  });

  it("reads the offset once per request on an authenticated route and never on health", async () => {
    await request(app).get("/api/v1/health");
    expect(readOffsetMs).not.toHaveBeenCalled();

    await request(app).get("/api/v1/auth/me").set("Cookie", librarianCookie);

    expect(readOffsetMs).toHaveBeenCalledTimes(1);
  });

  it("moves the business year of the catalogue rules after a 365 day jump", async () => {
    const before = await postReference();
    await postClock({ advanceDays: 365 });
    const after = await postReference();

    expect(before.status).toBe(400);
    expect(after.status).toBe(201);
  });

  it("reads the offset once for a signed payment callback and credits the payment", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 0 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 2000 });
    const confirmation = signedConfirmation({ paymentId, amountCents: 2000 }, REAL_NOW);
    await postClock({ advanceDays: 2 });
    readOffsetMs.mockClear();

    const response = await request(app)
      .post("/api/v1/payments/callback")
      .set("Content-Type", "application/json")
      .set({ "X-Timestamp": String(confirmation.timestamp), "X-Signature": String(confirmation.signature) })
      .send(confirmation.rawBody.toString());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ outcome: "CREDITED" });
    expect(readOffsetMs).toHaveBeenCalledTimes(1);
    expect((await findStoredPayment(connection, paymentId))?.succeededAt?.toISOString()).toBe("2026-12-21T10:00:00.000Z");
    expect(await connection.model(WALLET_TRANSACTION_MODEL).countDocuments({ memberId })).toBe(1);
  });

  it.each([
    ["GET", () => getClock(librarianCookie, appWithoutTimeTravel)],
    ["POST", () => postClock({ advanceDays: 1 }, librarianCookie, appWithoutTimeTravel)],
  ])("answers 404 on %s when time travel is off", async (_method, call) => {
    const response = await call();

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
