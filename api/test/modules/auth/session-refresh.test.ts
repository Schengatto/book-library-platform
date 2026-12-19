import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createAuthService, type AuthService } from "#src/modules/auth/service";
import { SESSION_MODEL } from "#src/modules/auth/session-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { TEST_PASSWORD, createUserWithPassword } from "../../support/login-as";

const DAY = 86_400_000;
const loginInstant = new Date("2027-03-01T10:00:00Z");

describe("session refresh", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let clock: FakeClock;
  let service: AuthService;
  let email: string;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  beforeEach(async () => {
    await connection.model(SESSION_MODEL).deleteMany({});
    clock = new FakeClock(loginInstant);
    service = createAuthService({ connection, realClock: clock });
    ({ email } = await createUserWithPassword(connection, "MEMBER"));
  });

  async function readSession() {
    return connection.model(SESSION_MODEL).findOne().lean<{ expiresAt: Date; createdAt: Date }>();
  }

  it("stores the login instant of the real clock and a 7-day expiry", async () => {
    await service.login(email, TEST_PASSWORD);

    const session = await readSession();
    expect(session?.createdAt).toEqual(loginInstant);
    expect(session?.expiresAt).toEqual(new Date(loginInstant.getTime() + 7 * DAY));
  });

  it("moves the expiry to 7 days from now after 6 days", async () => {
    const { token } = await service.login(email, TEST_PASSWORD);
    clock.advance({ days: 6 });

    const user = await service.resolveSession(token);

    expect(user?.email).toBe(email);
    expect((await readSession())?.expiresAt).toEqual(new Date(clock.now().getTime() + 7 * DAY));
  });

  it("does not touch the session twice within a minute", async () => {
    const { token } = await service.login(email, TEST_PASSWORD);
    const before = await readSession();
    clock.advance({ hours: 0.01 });

    await service.resolveSession(token);

    expect((await readSession())?.expiresAt).toEqual(before?.expiresAt);
  });

  it("returns null after 8 days without use", async () => {
    const { token } = await service.login(email, TEST_PASSWORD);
    clock.advance({ days: 8 });

    expect(await service.resolveSession(token)).toBeNull();
  });

  it("ends a session used every day 30 days after the login", async () => {
    const { token } = await service.login(email, TEST_PASSWORD);
    for (let day = 1; day <= 29; day += 1) {
      clock.advance({ days: 1 });
      expect(await service.resolveSession(token)).not.toBeNull();
    }
    expect((await readSession())?.expiresAt).toEqual(new Date(loginInstant.getTime() + 30 * DAY));

    clock.advance({ days: 1 });

    expect(await service.resolveSession(token)).toBeNull();
  });

  it("returns null for an unknown token and after logout", async () => {
    const { token } = await service.login(email, TEST_PASSWORD);
    await service.logout(token);

    expect(await service.resolveSession(token)).toBeNull();
    expect(await service.resolveSession("unknown")).toBeNull();
  });
});
