import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { createConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";
import { createPayWithMockProvider, type PayWithMockProvider } from "#src/modules/wallet/application/mock-provider";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { TEST_WEBHOOK_SECRET, createPaymentFixture, findStoredPayment, newPaymentId } from "../../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("payWithMockProvider", () => {
  let database: TestDatabase;
  let connection: Connection;
  let pay: PayWithMockProvider;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    const clock = new FakeClock(FIXTURE_NOW);
    const confirmPaymentCallback = createConfirmPaymentCallback({
      connection,
      businessClock: clock,
      realClock: clock,
      logger: createLogger("silent"),
      paymentWebhookSecret: TEST_WEBHOOK_SECRET,
    });
    pay = createPayWithMockProvider({
      connection,
      realClock: clock,
      paymentWebhookSecret: TEST_WEBHOOK_SECRET,
      confirmPaymentCallback,
    });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("confirms an own pending payment twice, crediting once", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 0 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 2000 });

    await expect(pay(memberId, paymentId)).resolves.toEqual({ outcomes: ["CREDITED", "REPEATED"] });

    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 2000 });
    const rows = await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId));
    expect(rows.filter((row) => row.type === "TOP_UP")).toHaveLength(1);
  });

  it("answers 404 to an unknown payment, a payment of another member and a payment that is not pending", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 0 });
    const otherMemberId = await createMemberFixture(connection, { balanceCents: 0 });
    const othersPaymentId = await createPaymentFixture(connection, { memberId: otherMemberId });
    const settledPaymentId = await createPaymentFixture(connection, { memberId, status: "SUCCEEDED" });

    for (const paymentId of [newPaymentId(), othersPaymentId, settledPaymentId]) {
      await expect(pay(memberId, paymentId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    }
    expect(await findStoredPayment(connection, othersPaymentId)).toMatchObject({ status: "PENDING" });
  });
});
