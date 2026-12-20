import { Types, type Connection } from "mongoose";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const BUSINESS_DAY_START = new Date("2027-03-10T09:00:00Z");

describe("confirmPickup", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(BUSINESS_DAY_START);

  const heldBorrowing = async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    const borrowing = await placeHoldFixture(connection, memberId, referenceId, clock.now());
    return { memberId, referenceId, borrowingId: borrowing._id.toHexString() };
  };

  const pickup = (borrowingId: string) => createConfirmPickup({ connection, businessClock: clock })(borrowingId);

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(() => {
    clock.set(BUSINESS_DAY_START);
  });

  afterAll(async () => {
    await database.stop();
  });

  it("puts the hold on loan with the purchase day and the frozen retail price", async () => {
    const { borrowingId } = await heldBorrowing();

    const view = await pickup(borrowingId);

    expect(view).toMatchObject({ id: borrowingId, status: "ON_LOAN", pickedUpAt: clock.now().toISOString() });
    expect(await connection.model(BORROWING_MODEL).findById(borrowingId).lean()).toMatchObject({
      status: "ON_LOAN",
      active: true,
      purchaseDay: "2027-07-09",
      retailPriceCents: 2000,
    });
  });

  it("answers NOT_FOUND on the second pickup", async () => {
    const { borrowingId } = await heldBorrowing();
    await pickup(borrowingId);

    await expect(pickup(borrowingId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("answers NOT_FOUND for an unknown or malformed id", async () => {
    await expect(pickup(new Types.ObjectId().toHexString())).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(pickup("not-an-id")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });
});
