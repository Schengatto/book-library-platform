import { Types, type Connection } from "mongoose";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { createRecordReturn } from "#src/modules/circulation/application/record-return";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("recordReturn", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const heldBorrowing = async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    const borrowing = await placeHoldFixture(connection, memberId, referenceId, clock.now());
    return { memberId, referenceId, borrowingId: borrowing._id.toHexString() };
  };

  const loanedBorrowing = async () => {
    const held = await heldBorrowing();
    await createConfirmPickup({ connection, businessClock: clock })(held.borrowingId);
    return held;
  };

  const giveBack = (borrowingId: string) => createRecordReturn({ connection, businessClock: clock, logger: createLogger("silent") })(borrowingId);

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(() => {
    clock.set(FIXTURE_NOW);
  });

  afterAll(async () => {
    await database.stop();
  });

  it("closes the loan with no late fee", async () => {
    const { borrowingId } = await loanedBorrowing();
    clock.advance({ days: 5 });

    const view = await giveBack(borrowingId);

    expect(view).toMatchObject({
      id: borrowingId,
      status: "RETURNED",
      closedAt: clock.now().toISOString(),
      lateFeesCents: 0,
    });
    expect(await connection.model(BORROWING_MODEL).findById(borrowingId).lean()).toMatchObject({
      status: "RETURNED",
      active: false,
    });
  });

  it("answers LOAN_PURCHASED for a purchased loan", async () => {
    const { borrowingId } = await loanedBorrowing();
    await connection.model(BORROWING_MODEL).updateOne({ _id: borrowingId }, { $set: { status: "PURCHASED" } });

    await expect(giveBack(borrowingId)).rejects.toMatchObject({
      code: "LOAN_PURCHASED",
      status: 409,
      message: "This book was purchased through late fees and belongs to the member",
    });
  });

  it("answers NOT_FOUND for a hold that is not collected yet", async () => {
    const { borrowingId } = await heldBorrowing();

    await expect(giveBack(borrowingId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("answers NOT_FOUND on the second return", async () => {
    const { borrowingId } = await loanedBorrowing();
    await giveBack(borrowingId);

    await expect(giveBack(borrowingId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("answers NOT_FOUND for an unknown or malformed id", async () => {
    await expect(giveBack(new Types.ObjectId().toHexString())).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(giveBack("not-an-id")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
