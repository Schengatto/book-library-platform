import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import {
  createConfirmPaymentCallback,
  type ConfirmPaymentCallback,
} from "#src/modules/wallet/application/confirm-payment";
import { topUpKey } from "#src/modules/wallet/domain/idempotency-keys";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import {
  TEST_WEBHOOK_SECRET,
  createPaymentFixture,
  findStoredPayment,
  newPaymentId,
  signedConfirmation,
} from "../../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("confirmPaymentCallback", () => {
  let database: TestDatabase;
  let connection: Connection;
  let confirm: ConfirmPaymentCallback;
  const clock = new FakeClock(FIXTURE_NOW);
  const logger = createLogger("silent");

  const topUpRows = async (memberId: string, paymentId: string) =>
    (await createLedgerRepository(connection).listForMember(new Types.ObjectId(memberId))).filter(
      (row) => row.idempotencyKey === topUpKey(paymentId),
    );
  const balanceOf = async (memberId: string) =>
    (await connection.model(USER_MODEL).findById(memberId).lean<{ balanceCents: number }>().exec())?.balanceCents;
  const confirmationOf = (paymentId: string, amountCents: number) => signedConfirmation({ paymentId, amountCents }, clock.now());

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    confirm = createConfirmPaymentCallback({
      connection,
      businessClock: clock,
      realClock: clock,
      logger,
      paymentWebhookSecret: TEST_WEBHOOK_SECRET,
    });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("credits a pending payment once and records the top-up", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 2000 });

    await expect(confirm(confirmationOf(paymentId, 2000))).resolves.toEqual({ outcome: "CREDITED" });

    expect(await balanceOf(memberId)).toBe(3000);
    expect(await findStoredPayment(connection, paymentId)).toMatchObject({ status: "SUCCEEDED", succeededAt: FIXTURE_NOW });
    expect(await topUpRows(memberId, paymentId)).toEqual([
      expect.objectContaining({
        type: "TOP_UP",
        amountCents: 2000,
        balanceAfterCents: 3000,
        cause: { kind: "PAYMENT", id: paymentId },
        createdAt: FIXTURE_NOW,
      }),
    ]);
    await expectLedgerConsistent(connection);
  });

  it("answers REPEATED to a second confirmation and changes nothing", async () => {
    const infoLog = jest.spyOn(logger, "info");
    const memberId = await createMemberFixture(connection, { balanceCents: 0 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 500 });
    await confirm(confirmationOf(paymentId, 500));

    await expect(confirm(confirmationOf(paymentId, 500))).resolves.toEqual({ outcome: "REPEATED" });

    expect(await balanceOf(memberId)).toBe(500);
    expect(await topUpRows(memberId, paymentId)).toHaveLength(1);
    expect(infoLog).toHaveBeenCalledWith({ paymentId }, "PaymentConfirmationRepeated");
  });

  it("orphans a payment of a deleted member with an error log and no ledger row", async () => {
    const errorLog = jest.spyOn(logger, "error");
    const memberId = await createMemberFixture(connection, { balanceCents: 0 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 2000 });
    await connection.model(USER_MODEL).updateOne({ _id: memberId }, { $set: { deletedAt: FIXTURE_NOW, email: null } });

    await expect(confirm(confirmationOf(paymentId, 2000))).resolves.toEqual({ outcome: "ORPHANED" });

    expect(await findStoredPayment(connection, paymentId)).toMatchObject({ status: "ORPHANED", succeededAt: null });
    expect(await topUpRows(memberId, paymentId)).toHaveLength(0);
    expect(await balanceOf(memberId)).toBe(0);
    expect(errorLog).toHaveBeenCalledWith({ paymentId, amountCents: 2000 }, expect.stringContaining("manual refund"));
    await expect(confirm(confirmationOf(paymentId, 2000))).resolves.toEqual({ outcome: "REPEATED" });
  });

  it("refuses a known payment confirmed with another amount", async () => {
    const warnLog = jest.spyOn(logger, "warn");
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 2000 });

    await expect(confirm(confirmationOf(paymentId, 1999))).rejects.toMatchObject({ code: "PAYMENT_MISMATCH", status: 409 });

    expect(await findStoredPayment(connection, paymentId)).toMatchObject({ status: "PENDING" });
    expect(await balanceOf(memberId)).toBe(1000);
    expect(warnLog).toHaveBeenCalledWith({ paymentId, amountCents: 1999 }, expect.any(String));
  });

  it("answers 404 to an unknown payment", async () => {
    await expect(confirm(confirmationOf(newPaymentId(), 2000))).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("rejects a bad signature with 401, a warn log without secret or signature, and no write", async () => {
    const warnLog = jest.spyOn(logger, "warn");
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const paymentId = await createPaymentFixture(connection, { memberId, amountCents: 2000 });
    const confirmation = confirmationOf(paymentId, 2000);
    const forged = { ...confirmation, signature: "0".repeat(64) };

    await expect(confirm(forged)).rejects.toMatchObject({ code: "UNAUTHENTICATED", status: 401 });
    await expect(confirm({ ...confirmation, signature: undefined })).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(confirm({ ...confirmation, timestamp: undefined })).rejects.toMatchObject({ code: "UNAUTHENTICATED" });

    expect(await findStoredPayment(connection, paymentId)).toMatchObject({ status: "PENDING" });
    expect(warnLog).toHaveBeenCalledWith({ paymentId }, expect.any(String));
    const loggedText = JSON.stringify(warnLog.mock.calls);
    expect(loggedText).not.toContain(TEST_WEBHOOK_SECRET);
    expect(loggedText).not.toContain(forged.signature);
    expect(loggedText).not.toContain(String(confirmation.signature));
  });

  it("rejects a signed body that is not valid with a validation error", async () => {
    const paymentId = newPaymentId();
    const invalidBodies = [
      { paymentId, amountCents: 2000, extra: true },
      { paymentId: "not-a-payment", amountCents: 2000 },
      { paymentId, amountCents: 20.5 },
      "not json",
    ];

    for (const body of invalidBodies) {
      await expect(confirm(signedConfirmation(body, clock.now()))).rejects.toMatchObject({ name: "ZodError" });
    }
  });
});
