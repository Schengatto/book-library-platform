import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { createCreateTopUp, type CreateTopUp } from "#src/modules/wallet/application/create-top-up";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { findStoredPayment } from "../../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("createTopUp", () => {
  let database: TestDatabase;
  let connection: Connection;
  let createTopUp: CreateTopUp;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    createTopUp = createCreateTopUp({ connection, businessClock: new FakeClock(FIXTURE_NOW) });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("stores a pending payment with a random pay_ id and leaves the wallet untouched", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });

    const created = await createTopUp(memberId, 2000);

    expect(created).toEqual({ paymentId: expect.stringMatching(/^pay_[0-9a-f]{24}$/), amountCents: 2000, status: "PENDING" });
    expect(await findStoredPayment(connection, created.paymentId)).toMatchObject({
      memberId: new Types.ObjectId(memberId),
      amountCents: 2000,
      status: "PENDING",
      createdAt: FIXTURE_NOW,
      succeededAt: null,
    });
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 1000 });
  });

  it("gives every top-up its own payment id", async () => {
    const memberId = await createMemberFixture(connection);

    const [first, second] = await Promise.all([createTopUp(memberId, 100), createTopUp(memberId, 100)]);

    expect(first.paymentId).not.toBe(second.paymentId);
  });
});
