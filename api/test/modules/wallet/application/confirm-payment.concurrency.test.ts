import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { createConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import {
  TEST_WEBHOOK_SECRET,
  createPaymentFixture,
  findStoredPayment,
  signedConfirmation,
} from "../../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("confirmPaymentCallback under concurrency", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("credits ten parallel confirmations of the same payment once", async () => {
    const clock = new FakeClock(FIXTURE_NOW);
    const confirm = createConfirmPaymentCallback({
      connection,
      businessClock: clock,
      realClock: clock,
      logger: createLogger("silent"),
      paymentWebhookSecret: TEST_WEBHOOK_SECRET,
    });
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 2000 });
    const confirmation = signedConfirmation({ paymentId, amountCents: 2000 }, clock.now());

    const results = await Promise.all(Array.from({ length: 10 }, () => confirm(confirmation)));

    const outcomes = results.map(({ outcome }) => outcome);
    expect(outcomes.filter((outcome) => outcome === "CREDITED")).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome === "REPEATED")).toHaveLength(9);
    const rows = await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId));
    expect(rows.filter((row) => row.type === "TOP_UP" && row.cause.id === paymentId)).toHaveLength(1);
    expect(await connection.model(USER_MODEL).findById(memberId).lean()).toMatchObject({ balanceCents: 3000 });
    expect(await findStoredPayment(connection, paymentId)).toMatchObject({ status: "SUCCEEDED" });
    await expectLedgerConsistent(connection);
  });
});
