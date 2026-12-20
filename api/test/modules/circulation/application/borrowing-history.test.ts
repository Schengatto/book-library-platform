import { Types, type Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createBorrowingHistory } from "#src/modules/circulation/application/borrowing-history";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { chargeableLateDays } from "#src/modules/wallet/domain/late-fees";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { insertBorrowingRows, type BorrowingRow } from "../../../support/borrowing-fixtures";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const MINUTE_MS = 60_000;

describe("borrowingHistory", () => {
  let database: TestDatabase;
  let connection: Connection;
  const clock = new FakeClock(FIXTURE_NOW);

  const history = (filters: Parameters<ReturnType<typeof createBorrowingHistory>>[0] = {}) =>
    createBorrowingHistory({ connection, businessClock: clock })(filters);

  const minutesBeforeNow = (minutes: number) => new Date(FIXTURE_NOW.getTime() - minutes * MINUTE_MS);

  const closedRow = (memberId: string, referenceId: string, minutes: number): BorrowingRow => ({
    memberId: new Types.ObjectId(memberId),
    referenceId: new Types.ObjectId(referenceId),
    status: "RETURNED",
    active: false,
    heldAt: minutesBeforeNow(minutes),
    closedAt: FIXTURE_NOW,
  });

  const isbnOf = async (referenceId: string) =>
    (await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean().exec())?.isbn ?? "";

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

  it("lists the borrowings of every member, newest first, with the member email", async () => {
    const olderMember = await createMemberFixture(connection, { email: "older@library.test" });
    const newerMember = await createMemberFixture(connection, { email: "newer@library.test" });
    const reference = await createReferenceFixture(connection);
    await insertBorrowingRows(connection, [closedRow(olderMember, reference, 30), closedRow(newerMember, reference, 10)]);

    const page = await history();

    expect(page.items.map(({ memberEmail }) => memberEmail)).toEqual(["newer@library.test", "older@library.test"]);
    expect(page.nextCursor).toBeNull();
  });

  it("counts chargeable late days only for open loans", async () => {
    const retailPriceCents = 100;
    const member = await createMemberFixture(connection);
    const returnedReference = await createReferenceFixture(connection);
    const onLoanReference = await createReferenceFixture(connection);
    await insertBorrowingRows(connection, [
      { ...closedRow(member, returnedReference, 30), dueDate: "2020-01-01" },
      {
        ...closedRow(member, onLoanReference, 10),
        status: "ON_LOAN",
        active: true,
        closedAt: null,
        dueDate: "2020-01-01",
        retailPriceCents,
      },
    ]);

    const page = await history();

    expect(page.items.map(({ status, lateDays }) => [status, lateDays])).toEqual([
      ["ON_LOAN", chargeableLateDays("2020-01-01", retailPriceCents, FIXTURE_NOW)],
      ["RETURNED", 0],
    ]);
  });

  it("pages 20 rows at a time with a cursor and ends with a null cursor", async () => {
    const member = await createMemberFixture(connection);
    const reference = await createReferenceFixture(connection);
    await insertBorrowingRows(
      connection,
      Array.from({ length: 25 }, (_, index) => closedRow(member, reference, index + 1)),
    );

    const firstPage = await history();
    const secondPage = await history({ cursor: firstPage.nextCursor ?? "" });

    expect(firstPage.items).toHaveLength(20);
    expect(firstPage.nextCursor).not.toBeNull();
    expect(secondPage.items).toHaveLength(5);
    expect(secondPage.nextCursor).toBeNull();
    expect(new Set([...firstPage.items, ...secondPage.items].map(({ id }) => id)).size).toBe(25);
  });

  it("rejects a malformed cursor with VALIDATION_ERROR", async () => {
    await expect(history({ cursor: "not-a-cursor" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("filters by member email and gives an empty page for an unknown email", async () => {
    const wanted = await createMemberFixture(connection, { email: "wanted@library.test" });
    const other = await createMemberFixture(connection);
    const reference = await createReferenceFixture(connection);
    await insertBorrowingRows(connection, [closedRow(wanted, reference, 5), closedRow(other, reference, 6)]);

    const page = await history({ email: "wanted@library.test" });
    const unknown = await history({ email: "nobody@library.test" });

    expect(page.items.map(({ memberEmail }) => memberEmail)).toEqual(["wanted@library.test"]);
    expect(unknown).toEqual({ items: [], nextCursor: null });
  });

  it("filters by ISBN and gives an empty page for an unknown ISBN", async () => {
    const member = await createMemberFixture(connection);
    const wantedReference = await createReferenceFixture(connection);
    const otherReference = await createReferenceFixture(connection);
    await insertBorrowingRows(connection, [closedRow(member, wantedReference, 5), closedRow(member, otherReference, 6)]);

    const page = await history({ isbn: await isbnOf(wantedReference) });
    const unknown = await history({ isbn: "9999999999" });

    expect(page.items.map(({ referenceId }) => referenceId)).toEqual([wantedReference]);
    expect(unknown.items).toEqual([]);
  });

  describe("status filter", () => {
    const seedStatuses = async () => {
      const member = await createMemberFixture(connection);
      const rowFor = async (overrides: Partial<BorrowingRow>, minutes: number): Promise<BorrowingRow> => ({
        ...closedRow(member, await createReferenceFixture(connection), minutes),
        ...overrides,
      });
      await insertBorrowingRows(connection, [
        await rowFor({ status: "HELD", active: true, holdExpiresAt: minutesBeforeNow(-60) }, 1),
        await rowFor({ status: "HELD", active: true, holdExpiresAt: minutesBeforeNow(60) }, 2),
        await rowFor({ status: "EXPIRED", active: false }, 3),
        await rowFor({ status: "CANCELLED", active: false }, 4),
      ]);
    };

    it("returns only the live holds for HELD", async () => {
      await seedStatuses();

      const page = await history({ status: "HELD" });

      expect(page.items.map(({ status }) => status)).toEqual(["HELD"]);
    });

    it("returns processed and not yet processed expired holds for EXPIRED", async () => {
      await seedStatuses();
      clock.advance({ hours: 2 });

      const page = await history({ status: "EXPIRED" });

      expect(page.items.map(({ status }) => status)).toEqual(["EXPIRED", "EXPIRED", "EXPIRED"]);
    });

    it("returns the stored status for the other statuses", async () => {
      await seedStatuses();

      const page = await history({ status: "CANCELLED" });

      expect(page.items.map(({ status }) => status)).toEqual(["CANCELLED"]);
    });
  });
});
