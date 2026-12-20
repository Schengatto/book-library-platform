import type { Connection, Types } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { createDeskSearch } from "#src/modules/circulation/application/desk-search";
import { createRecordReturn } from "#src/modules/circulation/application/record-return";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("deskSearch", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const search = (query: Parameters<ReturnType<typeof createDeskSearch>>[0]) =>
    createDeskSearch({ connection, businessClock: clock })(query);

  const pickUp = (borrowingId: Types.ObjectId) =>
    createConfirmPickup({ connection, businessClock: clock })(borrowingId.toHexString());

  const giveBack = (borrowingId: Types.ObjectId) =>
    createRecordReturn({ connection, businessClock: clock, logger: createLogger("silent") })(borrowingId.toHexString());

  const memberWithEmail = (email: string) => createMemberFixture(connection, { email, balanceCents: 5000 });

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  beforeEach(async () => {
    clock.set(FIXTURE_NOW);
    await connection.model(BORROWING_MODEL).deleteMany({});
  });

  afterAll(async () => {
    await database.stop();
  });

  it("lists the holds and the loans of a member found by email", async () => {
    const memberId = await memberWithEmail("reader@library.test");
    const heldReference = await createReferenceFixture(connection, { copies: 1 });
    const loanedReference = await createReferenceFixture(connection, { copies: 1 });
    const held = await placeHoldFixture(connection, memberId, heldReference);
    const loaned = await placeHoldFixture(connection, memberId, loanedReference);
    await pickUp(loaned._id);

    const result = await search({ email: "reader@library.test" });

    expect(result.holds.map(({ id }) => id)).toEqual([held._id.toHexString()]);
    expect(result.loans.map(({ id }) => id)).toEqual([loaned._id.toHexString()]);
    expect(result.holds[0]?.memberEmail).toBe("reader@library.test");
    expect(result.loans[0]?.status).toBe("ON_LOAN");
  });

  it("counts the Brussels days a loan is past its due date, zero when not yet due or on a hold", async () => {
    const memberId = await memberWithEmail("overdue@library.test");
    const held = await placeHoldFixture(connection, memberId, await createReferenceFixture(connection, { copies: 2 }));
    const loaned = await placeHoldFixture(connection, memberId, await createReferenceFixture(connection, { copies: 2 }));
    await pickUp(loaned._id);

    const onTime = await search({ email: "overdue@library.test" });
    clock.advance({ days: 25 });
    const overdue = await search({ email: "overdue@library.test" });

    expect(onTime.loans[0]?.lateDays).toBe(0);
    expect(overdue.loans[0]?.lateDays).toBe(4);
    expect(overdue.holds.map(({ id, lateDays }) => [id, lateDays])).toEqual([[held._id.toHexString(), 0]]);
  });

  it("lists the open borrowings of every member for an ISBN and skips the closed ones", async () => {
    const reference = await createReferenceFixture(connection, { copies: 3 });
    const firstHold = await placeHoldFixture(connection, await memberWithEmail("first@library.test"), reference);
    const secondLoan = await placeHoldFixture(connection, await memberWithEmail("second@library.test"), reference);
    const closed = await placeHoldFixture(connection, await memberWithEmail("third@library.test"), reference);
    await pickUp(secondLoan._id);
    await pickUp(closed._id);
    await giveBack(closed._id);

    const result = await search({ isbn: firstHold.isbn });

    expect(result.holds.map(({ memberEmail }) => memberEmail)).toEqual(["first@library.test"]);
    expect(result.loans.map(({ memberEmail }) => memberEmail)).toEqual(["second@library.test"]);
  });

  it("shows a hold past its expiry as EXPIRED among the holds", async () => {
    const memberId = await memberWithEmail("late@library.test");
    const held = await placeHoldFixture(connection, memberId, await createReferenceFixture(connection));
    clock.advance({ days: 3 });

    const result = await search({ isbn: held.isbn });

    expect(result.holds.map(({ status }) => status)).toEqual(["EXPIRED"]);
    expect(result.loans).toEqual([]);
  });

  it("shows a null email for a member whose account was deleted", async () => {
    const memberId = await memberWithEmail("gone@library.test");
    const held = await placeHoldFixture(connection, memberId, await createReferenceFixture(connection));
    await connection.model(USER_MODEL).updateOne({ _id: memberId }, { email: null, deletedAt: FIXTURE_NOW });

    const result = await search({ isbn: held.isbn });

    expect(result.holds.map(({ memberEmail }) => memberEmail)).toEqual([null]);
  });

  it("answers empty lists for an unknown email or ISBN", async () => {
    expect(await search({ email: "nobody@library.test" })).toEqual({ holds: [], loans: [] });
    expect(await search({ isbn: "9999999999" })).toEqual({ holds: [], loans: [] });
  });
});
